// OIB V2 claim verification (I02.02, I02.06, I03.01-I03.05, I06.08, I06.09). A bitemporal projection over
// INTELLIGENCE_CLAIM evidence first known at or before the cutoff: links claims into developments, compares
// structured facts across independent origins, separates vintage revisions from disputes, and replays the
// lifecycle so every earlier state stays visible. Summaries are tokenized only; source text grants no authority.
import { revokedPurposes } from './provider-rights.js';

export const CLAIM_MODEL = Object.freeze({
  version: 'oib-claims/1',
  linkWindowMs: 36 * 3_600_000, // publication proximity for text-linked claims
  factWindowMs: 45 * 86_400_000, // the same metric and period can be restated weeks later
  tokenJaccard: 0.5,
  staleMs: 12 * 3_600_000, // OIB V2 §6: unresolved after 12 h is downgraded
  closeMs: 7 * 86_400_000, // confirmed and quiet for 7 days is closed
  competingWindowMs: 24 * 3_600_000,
});
const M = CLAIM_MODEL;

// Authority comes from the configured source registry, never from claim text.
const OFFICIAL = {
  'federal-reserve': { publisher: 'FEDERAL_RESERVE', scope: 'MACRO_CROSS_ASSET' }, 'bls-indicators': { publisher: 'BLS', scope: 'MACRO_CROSS_ASSET' },
  'bls-calendar': { publisher: 'BLS', scope: 'MACRO_CROSS_ASSET' }, 'bea-releases': { publisher: 'BEA', scope: 'MACRO_CROSS_ASSET' },
  'ecb-releases': { publisher: 'ECB', scope: 'MACRO_CROSS_ASSET' }, 'sec-press': { publisher: 'SEC', scope: 'REGULATORY' },
  'federal-reserve:speeches': { publisher: 'FEDERAL_RESERVE', scope: 'MACRO_CROSS_ASSET' },
  'boe-news': { publisher: 'BANK_OF_ENGLAND', scope: 'MACRO_CROSS_ASSET' }, 'boj-whatsnew': { publisher: 'BANK_OF_JAPAN', scope: 'MACRO_CROSS_ASSET' },
};
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'its', 'are', 'was', 'has', 'have', 'will', 'board', 'release', 'releases', 'statement', 'announces', 'announced', 'press']);
const tokens = text => new Set(String(text ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w)));
const jaccard = (a, b) => { let shared = 0; for (const t of a) if (b.has(t)) shared += 1; const union = a.size + b.size - shared; return union ? shared / union : 0; };
const ms = value => Date.parse(value);

export function classifySource(sourceId, body = {}) {
  // Issuer filings arrive per issuer as sec-edgar:<ticker>.
  const official = OFFICIAL[sourceId] ?? (/^sec-edgar:[A-Z0-9.]{1,12}$/.test(sourceId) ? { publisher: 'SEC_EDGAR', scope: 'ISSUER' } : null);
  if (official) return { authority: 'OFFICIAL_PRIMARY', origin: official.publisher, scope: official.scope, contentType: 'FACT_AS_PUBLISHED' };
  const kind = body.sourceKind;
  return { authority: 'SECONDARY_UNVERIFIED', origin: body.syndicationFamily ?? body.publisher ?? sourceId, scope: body.scope ?? 'UNSCOPED',
    contentType: kind === 'SOCIAL' ? 'RUMOR' : kind === 'ANALYST' ? 'ATTRIBUTED_OPINION' : 'REPORTED_CLAIM' };
}

function normalize(row) {
  const body = typeof row.body === 'string' ? JSON.parse(row.body) : row.body;
  const source = classifySource(row.source_id ?? row.sourceId, body);
  return { id: row.id, sourceId: row.source_id ?? row.sourceId, publishedAt: row.published_at ?? row.publishedAt, firstKnownAt: row.first_known_at ?? row.firstKnownAt,
    eventId: body.eventId ?? row.id, revision: body.revision ?? 1, change: body.change ?? null, withdrawn: body.state === 'WITHDRAWN' || body.change === 'WITHDRAWAL',
    summary: body.summary ?? '', url: body.url ?? null, instruments: [...new Set([...(body.instruments ?? []), ...(row.instrument ? [row.instrument] : [])])],
    facts: Array.isArray(body.facts) ? body.facts.filter(f => f && typeof f.metric === 'string' && f.period != null && Number.isFinite(f.value)) : [],
    tokens: tokens(body.summary), form: /\bForm (\S+)$/.exec(body.summary ?? '')?.[1] ?? null, ...source };
}

function linked(a, b) {
  if (a.eventId === b.eventId) return 'SAME_EVENT';
  // An issuer amendment (8-K/A, 10-Q/A, 10-K/A) corrects the issuer's latest earlier filing of the base form.
  const [early, late] = ms(a.publishedAt) <= ms(b.publishedAt) ? [a, b] : [b, a];
  if (early.origin === 'SEC_EDGAR' && late.origin === 'SEC_EDGAR' && late.form === `${early.form}/A` &&
      early.instruments.some(i => late.instruments.includes(i)) && ms(late.publishedAt) - ms(early.publishedAt) <= M.factWindowMs) return 'AMENDMENT';
  // Filing titles are templated ("X filed Form Y"); text overlap between filings is not evidence of one development.
  if (a.origin === 'SEC_EDGAR' || b.origin === 'SEC_EDGAR') return null;
  const apart = Math.abs(ms(a.publishedAt) - ms(b.publishedAt));
  const factKeys = new Set(a.facts.map(f => `${f.metric}:${f.period}:${f.role ?? ''}`));
  if (apart <= M.factWindowMs && b.facts.some(f => factKeys.has(`${f.metric}:${f.period}:${f.role ?? ''}`) && f.role === 'CURRENT')) return 'SHARED_FACT';
  const instrumentsCompatible = (!a.instruments.length && !b.instruments.length) || a.instruments.some(i => b.instruments.includes(i));
  if (apart <= M.linkWindowMs && instrumentsCompatible && jaccard(a.tokens, b.tokens) >= M.tokenJaccard) return 'TEXT_AND_TIME';
  return null;
}

// Same metric and period with different values: a declared vintage change (advance/second/third estimate,
// preliminary/revised) is a revision; otherwise it is a conflict.
function compareFacts(members) {
  const byKey = new Map();
  for (const member of members) for (const fact of member.facts) {
    if (fact.role && fact.role !== 'CURRENT') continue;
    const key = `${fact.metric}:${fact.period}:${fact.unit ?? ''}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ member, fact });
  }
  const conflicts = [], revisions = [];
  for (const [key, list] of byKey) for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
    const a = list[i], b = list[j];
    if (a.fact.value === b.fact.value || a.member.id === b.member.id) continue;
    const vintage = (a.fact.estimate ?? a.fact.preliminary ?? null) !== (b.fact.estimate ?? b.fact.preliminary ?? null);
    const record = { key, values: [a.fact.value, b.fact.value], claims: [a.member.id, b.member.id], origins: [a.member.origin, b.member.origin] };
    if (vintage || (a.member.eventId === b.member.eventId)) revisions.push({ ...record, vintages: [a.fact.estimate ?? a.fact.preliminary ?? null, b.fact.estimate ?? b.fact.preliminary ?? null] });
    else conflicts.push({ ...record, officialVersusSecondary: (a.member.authority === 'OFFICIAL_PRIMARY') !== (b.member.authority === 'OFFICIAL_PRIMARY') });
  }
  return { conflicts, revisions };
}

// Status from the members known so far (no time effects).
function assess(members) {
  const { conflicts, revisions } = compareFacts(members);
  const latestByEvent = new Map();
  for (const member of members) if (!latestByEvent.has(member.eventId) || member.revision > latestByEvent.get(member.eventId).revision) latestByEvent.set(member.eventId, member);
  const current = [...latestByEvent.values()];
  const origins = new Set(current.filter(m => !m.withdrawn).map(m => m.origin));
  const official = current.some(m => m.authority === 'OFFICIAL_PRIMARY' && !m.withdrawn);
  const refuted = conflicts.filter(c => c.officialVersusSecondary).flatMap(c => c.claims.filter(id => current.find(m => m.id === id)?.authority !== 'OFFICIAL_PRIMARY'));
  const unresolved = conflicts.filter(c => !c.officialVersusSecondary);
  let status, lifecycle;
  if (current.every(m => m.withdrawn)) { status = 'WITHDRAWN'; lifecycle = 'WITHDRAWN'; }
  else if (unresolved.length) { status = 'DISPUTED'; lifecycle = 'DISPUTED'; }
  else if (official) { status = 'CONFIRMED'; lifecycle = 'CONFIRMED'; }
  else if (origins.size >= 2) { status = 'CONFIRMED'; lifecycle = 'CORROBORATED'; }
  else { status = 'TENTATIVE'; lifecycle = 'DETECTED_UNVERIFIED'; }
  const amended = current.some(m => m.form?.endsWith('/A')) && current.some(m => m.form && !m.form.endsWith('/A'));
  if (lifecycle !== 'WITHDRAWN' && (amended || current.some(m => m.revision > 1 && m.change !== 'FIRST_OBSERVATION'))) lifecycle = `${lifecycle}_AFTER_CORRECTION`;
  return { status, lifecycle, independentOrigins: [...origins].sort(), official, conflicts: unresolved, refutedClaims: [...new Set(refuted)], revisions,
    basis: official ? 'OFFICIAL_DOCUMENT' : origins.size >= 2 ? 'TWO_INDEPENDENT_ORIGINS' : 'SINGLE_ORIGIN' };
}

export function verifyClaims(rows, cutoff) {
  const cut = ms(cutoff);
  if (!Number.isFinite(cut)) throw new TypeError('cutoff must be an ISO time');
  const claims = rows.map(normalize).filter(c => ms(c.firstKnownAt) <= cut && Number.isFinite(ms(c.publishedAt)))
    .sort((a, b) => ms(a.firstKnownAt) - ms(b.firstKnownAt) || a.id.localeCompare(b.id));
  const parent = claims.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const links = [];
  for (let i = 0; i < claims.length; i += 1) for (let j = i + 1; j < claims.length; j += 1) {
    const reason = linked(claims[i], claims[j]);
    if (reason) { parent[find(j)] = find(i); links.push({ claims: [claims[i].id, claims[j].id], reason }); }
  }
  const groups = new Map();
  claims.forEach((claim, i) => { const root = find(i); if (!groups.has(root)) groups.set(root, []); groups.get(root).push(claim); });
  const developments = [...groups.values()].map(members => {
    // Replay arrivals so each earlier state remains inspectable (no retrospective promotion).
    const history = [];
    for (let k = 1; k <= members.length; k += 1) {
      const state = assess(members.slice(0, k));
      if (!history.length || history.at(-1).lifecycle !== state.lifecycle) history.push({ at: members[k - 1].firstKnownAt, lifecycle: state.lifecycle, status: state.status, trigger: members[k - 1].id });
    }
    const final = assess(members);
    const lastArrival = ms(members.at(-1).firstKnownAt);
    if (final.status === 'TENTATIVE' && cut - lastArrival >= M.staleMs) {
      history.push({ at: new Date(lastArrival + M.staleMs).toISOString(), lifecycle: 'STALE_UNRESOLVED', status: 'TENTATIVE', trigger: 'TIME' });
    } else if (final.status === 'CONFIRMED' && !final.lifecycle.endsWith('AFTER_CORRECTION') && cut - lastArrival >= M.closeMs) {
      history.push({ at: new Date(lastArrival + M.closeMs).toISOString(), lifecycle: 'CLOSED', status: 'CONFIRMED', trigger: 'TIME' });
    }
    const id = members[0].id;
    return { id, title: members.at(-1).summary, members: members.map(m => ({ id: m.id, eventId: m.eventId, sourceId: m.sourceId, origin: m.origin, authority: m.authority, contentType: m.contentType,
      publishedAt: m.publishedAt, firstKnownAt: m.firstKnownAt, revision: m.revision, url: m.url })),
      scope: members.find(m => m.scope !== 'UNSCOPED')?.scope ?? 'UNSCOPED', instruments: [...new Set(members.flatMap(m => m.instruments))].sort(),
      firstPublishedAt: members.map(m => m.publishedAt).sort()[0], lastKnownAt: members.at(-1).firstKnownAt,
      status: final.status, basis: final.basis, lifecycle: history.at(-1).lifecycle, history, independentOrigins: final.independentOrigins,
      conflicts: final.conflicts, refutedClaims: final.refutedClaims, revisions: final.revisions, competingCatalysts: [] };
  });
  // Catalyst competition: developments that could explain the same instruments in the same window.
  for (const d of developments) {
    d.competingCatalysts = developments.filter(o => o.id !== d.id && Math.abs(ms(o.firstPublishedAt) - ms(d.firstPublishedAt)) <= M.competingWindowMs &&
      (d.scope === 'MACRO_CROSS_ASSET' || o.scope === 'MACRO_CROSS_ASSET' || o.instruments.some(i => d.instruments.includes(i)))).map(o => o.id);
  }
  developments.sort((a, b) => ms(b.lastKnownAt) - ms(a.lastKnownAt));
  const count = key => developments.filter(d => d.status === key).length;
  return { model: M.version, cutoff, claims: claims.length, developments, links: links.length,
    counts: { developments: developments.length, confirmed: count('CONFIRMED'), tentative: count('TENTATIVE'), disputed: count('DISPUTED'), withdrawn: count('WITHDRAWN'),
      stale: developments.filter(d => d.lifecycle === 'STALE_UNRESOLVED').length, revisions: developments.reduce((n, d) => n + d.revisions.length, 0) },
    note: 'Confirmed means an official document or two independent origins state it, not that it caused any market move. No numerical confidence is assigned.' };
}

export function claimVerification(db, cutoff) {
  const rows = db.prepare(`SELECT id, source_id, instrument, published_at, first_known_at, body FROM evidence
    WHERE kind='INTELLIGENCE_CLAIM' AND first_known_at <= ? ORDER BY first_known_at DESC LIMIT 500`).all(cutoff);
  const visible = rows.filter(row => !revokedPurposes(String(row.source_id).split(':')[0]).includes('private_display'));
  const result = verifyClaims(visible, cutoff);
  result.hiddenByRevocation = rows.length - visible.length;
  const reviews = reviewState(db, cutoff);
  for (const development of result.developments) {
    const review = reviews.get(development.id) ?? null;
    development.review = review;
    development.displayStatus = review?.withdrawn ? 'WITHDRAWN_BY_FOUNDER' : review?.override?.status ?? development.status;
  }
  // Founder-flagged developments first; the machine order is otherwise kept.
  result.developments.sort((a, b) => Number(Boolean(b.review?.flagged)) - Number(Boolean(a.review?.flagged)));
  result.counts.flagged = result.developments.filter(d => d.review?.flagged).length;
  result.counts.founderWithdrawn = result.developments.filter(d => d.review?.withdrawn).length;
  return result;
}

// I06.03: founder flag, withdrawal and recorded status override. Stored as append-only evidence; the machine
// assessment is never rewritten, and both are shown side by side.
export const REVIEW = Object.freeze({ kind: 'DEVELOPMENT_REVIEW', source: 'founder-review', version: 'development-review/1',
  rightsProfile: 'founder-local-review/1', actions: ['FLAG', 'UNFLAG', 'WITHDRAW', 'RESTORE', 'OVERRIDE', 'CLEAR_OVERRIDE'],
  overrides: ['CONFIRMED', 'TENTATIVE', 'DISPUTED', 'WITHDRAWN'] });

export function recordReview(db, input, recordedAt, appendEvidence) {
  const { development, action, status = null, note = '' } = input ?? {};
  if (typeof development !== 'string' || !/^[a-f0-9]{64}$/.test(development) || !REVIEW.actions.includes(action) ||
      (action === 'OVERRIDE') !== REVIEW.overrides.includes(status) || (action !== 'OVERRIDE' && status !== null) ||
      typeof note !== 'string' || note.length > 280 || [...note].some(ch => ch.codePointAt(0) < 32)) throw new TypeError('Invalid development review');
  if (!claimVerification(db, recordedAt).developments.some(d => d.id === development)) return null;
  const count = db.prepare('SELECT count(*) AS n FROM evidence WHERE kind=? AND source_id=? AND json_extract(body,\'$.development\')=?')
    .get(REVIEW.kind, REVIEW.source, development).n;
  return appendEvidence(db, { kind: REVIEW.kind, source: REVIEW.source, key: [development, count + 1], receivedAt: recordedAt, processedAt: recordedAt,
    producerVersion: REVIEW.version, rightsProfile: REVIEW.rightsProfile, lineage: [development],
    body: { development, revision: count + 1, action, status, note, actor: 'FOUNDER_LOCAL', recordedAt } });
}

export function reviewState(db, cutoff) {
  const state = new Map();
  for (const row of db.prepare(`SELECT body FROM evidence WHERE kind=? AND source_id=? AND first_known_at<=? ORDER BY first_known_at, rowid`)
    .all(REVIEW.kind, REVIEW.source, cutoff)) {
    const r = JSON.parse(row.body);
    const s = state.get(r.development) ?? { flagged: false, withdrawn: false, override: null, history: [] };
    if (r.action === 'FLAG') s.flagged = true; else if (r.action === 'UNFLAG') s.flagged = false;
    else if (r.action === 'WITHDRAW') s.withdrawn = true; else if (r.action === 'RESTORE') s.withdrawn = false;
    else if (r.action === 'OVERRIDE') s.override = { status: r.status, note: r.note, at: r.recordedAt }; else if (r.action === 'CLEAR_OVERRIDE') s.override = null;
    s.history.push({ at: r.recordedAt, action: r.action, status: r.status, note: r.note });
    state.set(r.development, s);
  }
  return state;
}
