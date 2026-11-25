// Grounded Genesis brief: deterministic statements composed from recorded evidence, every one passed through
// the evidence-grounding gate before it can be served. No model call, probability or recommendation.
import { validateGroundedNote } from './evidence-grounding.js';
import { claimVerification } from './claim-verification.js';

const FRAMES = { 15: 'Fifteen-second', 60: 'One-minute', 300: 'Five-minute', 900: 'Fifteen-minute', 3600: 'One-hour' };
// Prose carries no digits that are not values in the cited evidence (the five-bar period is named in words).
const TRENDS = { EMA_ABOVE_SMA: 'five-bar EMA above five-bar SMA', EMA_BELOW_SMA: 'five-bar EMA below five-bar SMA', AVERAGES_EQUAL: 'five-bar EMA equal to five-bar SMA' };
const PUBLISHERS = { FEDERAL_RESERVE: 'The Federal Reserve Board', BLS: 'BLS', BEA: 'BEA', ECB: 'The ECB', SEC: 'The SEC', SEC_EDGAR: 'SEC EDGAR' };
const words = value => String(value ?? '').toLowerCase().replaceAll('_', ' ');

export function composeBrief(db, instrument, cutoff) {
  const statements = [];
  const attention = db.prepare(`SELECT id, body FROM evidence WHERE kind='ATTENTION_STATE' AND instrument=? AND first_known_at<=?
    ORDER BY first_known_at DESC, rowid DESC LIMIT 1`).get(instrument, cutoff);
  if (attention) {
    const a = JSON.parse(attention.body);
    statements.push({ evidenceIds: [attention.id], text: a.eligible
      ? `Attention for ${instrument} is ${words(a.tier)} in a ${words(a.phase)} phase, direction ${words(a.direction)}, score ${Number(a.score).toFixed(3)} (attention priority, revision ${a.revision}).`
      : `Attention for ${instrument} is ineligible: ${a.reasons.map(words).join(', ') || 'no reason recorded'} (revision ${a.revision}).` });
    if (a.firstDetectedAt) statements.push({ evidenceIds: [attention.id], text: `The current detection for ${instrument} keeps its first-detection record; later evidence cannot move it.` });
  }
  for (const timeframe of [60, 300, 3600]) {
    const row = db.prepare(`SELECT id, body FROM evidence WHERE kind='TECHNICAL_OBSERVATION' AND instrument=? AND first_known_at<=?
      AND json_extract(body,'$.marketStructure.timeframe')=? ORDER BY first_known_at DESC, rowid DESC LIMIT 1`).get(instrument, cutoff, timeframe);
    if (!row) continue;
    const s = JSON.parse(row.body).marketStructure;
    const parts = [`${FRAMES[timeframe]} structure for ${instrument} is ${words(s.state)}`, TRENDS[s.trend] ?? words(s.trend), `volatility ${words(s.volatility)}`];
    if (s.rsi !== null) parts.push(`RSI ${Number(s.rsi).toFixed(1)}`);
    statements.push({ evidenceIds: [row.id], text: `${parts.join(', ')}.` });
  }
  const claims = claimVerification(db, cutoff).developments
    .filter(d => !d.review?.withdrawn && (d.scope === 'MACRO_CROSS_ASSET' || d.instruments.includes(instrument))).slice(0, 3);
  for (const d of claims) {
    statements.push({ evidenceIds: d.members.slice(-3).map(m => m.id),
      text: `${PUBLISHERS[d.members.at(-1).origin] ?? d.members.at(-1).origin} published "${d.title}" (${words(d.lifecycle)}; basis ${words(d.basis)}). No market effect is attributed.` });
  }
  return statements;
}

export function intelligenceBrief(db, instrument, cutoff) {
  if (typeof instrument !== 'string' || !/^[A-Z0-9.-]{1,20}$/.test(instrument)) throw new TypeError('Invalid instrument');
  const result = validateGroundedNote(db, composeBrief(db, instrument, cutoff), cutoff);
  return { model: 'genesis-brief/1', instrument, cutoff, ...result, modelInvoked: false,
    note: 'Each statement cites the evidence it was composed from and passed the grounding gate; rejected statements are withheld.' };
}
