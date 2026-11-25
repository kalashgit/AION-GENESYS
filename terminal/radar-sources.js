// Sources page: registry, purpose-specific rights and technology roles. Never shows credential values.
const $ = id => document.getElementById(id);
const PURPOSES = ['observe', 'retain', 'derive', 'private_display', 'ai_inference', 'external_model_transfer', 'model_training', 'redistribute', 'broker_write'];
let snapshot;
let selected;
let technology;
let tab = 'sources';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
const ago = (iso, now = Date.now()) => { if (!iso) return '—'; const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000)); return s < 120 ? `${s}s ago` : s < 7200 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
const health = source => source.status === 'synthetic' ? ['Fixture', 'subtle'] : source.status === 'ok' && !source.stale ? ['Healthy', 'ok'] : source.status === 'waiting' ? ['Waiting', 'subtle'] : [source.error ? `Failing · ${source.error}` : 'Stale', 'warning'];
const mode = source => source.status === 'synthetic' ? 'FIXTURE' : source.kind === 'market' ? 'LIVE STREAM + REST' : source.kind === 'news' ? 'LIVE POLL' : source.kind?.toUpperCase() ?? '—';

function renderSummary() {
  const sources = snapshot?.sources ?? [];
  const healthy = sources.filter(source => health(source)[1] === 'ok').length;
  const failing = sources.filter(source => health(source)[1] === 'warning').length;
  const aiDenied = (snapshot?.providers ?? []).filter(provider => !provider.purposes.ai_inference).length;
  const cards = [['Configured sources', String(sources.length)], ['Healthy', String(healthy)], ['Stale or failing', String(failing)],
    ['AI use denied', `${aiDenied} / ${(snapshot?.providers ?? []).length} providers`], ['eToro', snapshot?.broker ? 'Connected (read-only)' : 'Not connected'],
    ['Independent bar audit', !audit ? 'Not run' : audit.status === 'UNAVAILABLE' ? `Unavailable (${audit.reason.toLowerCase().replaceAll('_', ' ')})`
      : `${audit.matched}/${audit.storedClosedBars} matched${audit.mismatched ? ` · ${audit.mismatched} mismatched` : ''} · ${ago(audit.auditedAt, Date.now())}`]];
  $('sources-summary').replaceChildren(...cards.map(([label, value]) => { const card = node('div', 'summary-card'); card.append(node('span', '', label), node('b', '', value)); return card; }));
}

function renderRegistry() {
  const now = Date.now();
  $('source-registry').replaceChildren(...(snapshot?.sources ?? []).map(source => {
    const tr = node('tr', source.id === selected ? 'selected-row' : '');
    const name = node('button', 'link-button', source.name ?? source.id);
    name.type = 'button';
    name.addEventListener('click', () => { selected = source.id; render(); });
    const cell = node('td'); cell.append(name, node('small', '', source.id));
    const [label, tone] = health(source);
    const pill = node('span', `status-pill ${tone}`, label);
    const healthCell = node('td'); healthCell.append(pill);
    tr.append(cell, node('td', '', source.kind ?? '—'), node('td', '', mode(source)), node('td', '', ago(source.updated_at, now)),
      node('td', '', source.data_at && source.updated_at ? `${Math.max(0, Math.round((Date.parse(source.updated_at) - Date.parse(source.data_at)) / 1000))}s data age` : '—'),
      node('td', '', source.interval_ms ? `${Math.round(source.interval_ms / 1000)}s` : '—'), healthCell);
    return tr;
  }));
  $('rights-table').replaceChildren(...(snapshot?.providers ?? []).map(provider => {
    const tr = node('tr');
    const name = node('td', '', provider.name); name.append(node('small', '', provider.status));
    tr.append(name, node('td', '', provider.decision.toLowerCase().replaceAll('_', ' ')),
      ...PURPOSES.map(purpose => node('td', provider.purposes[purpose] ? 'up' : 'muted', provider.purposes[purpose] ? 'ALLOW' : 'DENY')), controlCell(provider));
    return tr;
  }));
  if (technology) {
    $('tech-note').textContent = `${technology.note} Source: ${technology.source} at ${technology.candidate?.slice(0, 7)}.`;
    const labels = { recordedDecisions: 'Recorded decisions', resolvedPendingIndependentReview: 'Resolved, pending review', awaitingFounderDisposition: 'Awaiting founder disposition',
      blockedOnExternalDependency: 'Blocked', activeProductPackages: 'Active product packages', referenceInvariantsVerified: 'Reference invariants verified',
      isolatedResearchTooling: 'Isolated research tooling', evaluatedNotAdopted: 'Evaluated, not adopted', heldReference: 'Held reference' };
    $('tech-counts').replaceChildren(...Object.entries(labels).filter(([key]) => technology.registerCounts?.[key] !== undefined)
      .map(([key, label]) => { const pair = node('div'); pair.append(node('dt', '', label), node('dd', '', String(technology.registerCounts[key]))); return pair; }));
    $('tech-table').replaceChildren(...technology.technologies.map(item => {
      const tr = node('tr');
      const decision = node('td', '', item.decision ?? '—');
      if (item.founderApprovalRequired && item.status !== 'BLOCKED') decision.append(node('small', '', 'Founder disposition required'));
      tr.append(node('td', '', item.gate), node('td', '', item.name), node('td', '', (item.category ?? 'unrecorded').replaceAll('_', ' ').toLowerCase()),
        node('td', item.status === 'BLOCKED' ? 'caution' : item.status === 'TESTED_CONTROLLED' ? 'up' : 'muted', item.status.replaceAll('_', ' ').toLowerCase()),
        decision, node('td', '', item.blocker ?? item.nextAction ?? '—'));
      return tr;
    }));
  }
}

const ACTIVE = ['observe', 'retain', 'derive', 'private_display'];
let revoked = {};
async function loadRevocations() {
  try { revoked = (await (await fetch('/api/rights/revocations', { signal: AbortSignal.timeout(5000) })).json()).active ?? {}; render(); } catch { /* keep last */ }
}
// Two-step founder control: the first press arms, the second within five seconds records the revocation or restoration.
function controlCell(provider) {
  const cell = node('td');
  const isRevoked = (revoked[provider.id] ?? []).length > 0;
  const button = node('button', 'chip', isRevoked ? 'Restore' : 'Revoke');
  button.type = 'button';
  button.setAttribute('aria-label', `${isRevoked ? 'Restore' : 'Revoke'} rights for ${provider.name}`);
  button.addEventListener('click', async () => {
    if (button.dataset.armed !== '1') {
      button.dataset.armed = '1'; button.textContent = isRevoked ? 'Confirm restore' : 'Confirm revoke + delete data';
      setTimeout(() => { button.dataset.armed = ''; button.textContent = isRevoked ? 'Restore' : 'Revoke'; }, 5000);
      return;
    }
    const response = await fetch('/api/rights/revoke', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'rights' },
      body: JSON.stringify({ provider: provider.id, action: isRevoked ? 'RESTORE' : 'REVOKE', purposes: isRevoked ? revoked[provider.id] : ACTIVE }) });
    const result = response.ok ? await response.json() : null;
    $('rights-note').textContent = result ? `${provider.name}: ${isRevoked ? 'restored' : 'revoked'} · ${Object.entries(result.outcome).map(([k, v]) => `${k} ${v}`).join(' · ')}` : 'Rights change not recorded.';
    await loadRevocations();
  });
  cell.append(button);
  if (isRevoked) cell.append(node('small', '', `revoked: ${revoked[provider.id].join(', ')}`));
  return cell;
}

function renderInspector() {
  const source = (snapshot?.sources ?? []).find(item => item.id === selected) ?? snapshot?.sources?.[0];
  if (!source) { $('source-inspector').replaceChildren(node('dt', '', 'Source'), node('dd', '', 'None configured')); return; }
  const provider = (snapshot?.providers ?? []).find(item => source.id.startsWith(item.id));
  const rows = [['Source', source.name ?? source.id], ['Identifier', source.id], ['Endpoint', source.url ?? 'Provider stream'], ['Health', health(source)[0]],
    ['Last successful poll', source.updated_at ?? '—'], ['Last attempt', source.attempted_at ?? '—'], ['Latest data time', source.data_at ?? '—']];
  if (source.trade_span) rows.push(['Trade continuity', JSON.stringify(source.trade_span).slice(0, 160)]);
  if (source.reconciliation) rows.push(['REST reconciliation', `${source.reconciliation.status} · ${source.reconciliation.inserted_count ?? 0} repaired`]);
  if (provider) rows.push(['Rights decision', provider.decision.toLowerCase().replaceAll('_', ' ')], ['Allowed purposes', PURPOSES.filter(purpose => provider.purposes[purpose]).join(', ') || 'none']);
  rows.push(['Limitations', source.kind === 'market' ? 'Liveness is not proof of complete coverage; gaps are reported separately.' : 'Official metadata only; no full-text redistribution.']);
  $('source-inspector').replaceChildren(...rows.flatMap(([label, value]) => [node('dt', '', label), node('dd', '', value)]));
}

function render() {
  if (!snapshot) return;
  renderSummary();
  renderRegistry();
  renderInspector();
  for (const panel of document.querySelectorAll('[data-tab-panel]')) panel.hidden = panel.dataset.tabPanel !== tab;
}

let audit = null;
async function loadAudit() {
  try {
    const response = await fetch('/api/audit/bars', { signal: AbortSignal.timeout(5000) });
    if (response.ok) { audit = (await response.json()).audits[0] ?? null; render(); }
  } catch { /* the card keeps its last value */ }
}

export function initSources() {
  void loadRevocations();
  void loadAudit();
  setInterval(() => { if (!document.hidden) void loadAudit(); }, 120_000);
  document.addEventListener('genesis:snapshot', event => { snapshot = event.detail; render(); });
  for (const button of $('registry-tabs').querySelectorAll('button')) {
    button.addEventListener('click', async () => {
      tab = button.dataset.tab;
      for (const sibling of button.parentElement.children) { sibling.classList.toggle('active', sibling === button); sibling.setAttribute('aria-pressed', String(sibling === button)); }
      if (tab === 'technology' && !technology) {
        try {
          const response = await fetch('/api/sources/technology', { signal: AbortSignal.timeout(5000) });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          technology = await response.json();
        } catch (error) { $('tech-note').textContent = `Technology register unavailable (${error.message}).`; }
      }
      render();
    });
  }
}
