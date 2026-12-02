// Sources page: registry, purpose-specific rights and technology roles. Never shows credential values.
const $ = id => document.getElementById(id);
const PURPOSES = ['observe', 'retain', 'derive', 'private_display', 'ai_inference', 'external_model_transfer', 'model_training', 'redistribute', 'broker_write'];
let snapshot;
let selected;
let technology;
let coverage;
let tab = 'sources';
const STATE_CLASS = { CONNECTED: 'up', FOUNDER_ENABLED: 'caution', NEEDS_KEY: 'caution', FOUNDER_TERMS: 'caution', PARTLY_BUILT: 'muted', LATER: 'muted', HELD: 'muted', EXCLUDED: 'down' };
const words = text => String(text).replaceAll('_', ' ').toLowerCase();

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
    const labels = { recordedDecisions: 'Recorded decisions', resolvedPendingIndependentReview: 'Resolved, pending review', awaitingFounderDisposition: 'Awaiting founder disposition', founderDispositionsRecorded: 'Founder dispositions recorded',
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
  if (coverage) renderCoverage();
}

// Sweep 8: Intelligence Bureau coverage map (Master Codex sources), decisions and next actions.
function renderCoverage() {
  $('coverage-note').textContent = `${coverage.note} Map ${coverage.model}.`;
  $('coverage-layers').replaceChildren(...coverage.layers.map(layer => {
    const pair = node('div'); pair.append(node('dt', '', layer.label), node('dd', '', `${layer.connected} / ${layer.total} connected`)); return pair;
  }));
  $('coverage-actions').replaceChildren(...(coverage.founderActions.length ? coverage.founderActions.map(a => node('li', '', `${a.name}: ${a.next}`))
    : [node('li', 'muted', 'Nothing waiting on you.')]));
  const labels = Object.fromEntries(coverage.layers.map(l => [l.id, l.label]));
  $('coverage-table').replaceChildren(...coverage.entries.map(entry => {
    const tr = node('tr');
    const state = node('td', STATE_CLASS[entry.state] ?? '', words(entry.state));
    state.title = coverage.states[entry.state] ?? '';
    const detail = node('td', '', entry.detail);
    if (entry.next) detail.append(node('small', '', `Next: ${entry.next}`));
    tr.append(node('td', '', labels[entry.layer] ?? entry.layer), node('td', '', entry.name), state, node('td', '', entry.access),
      node('td', entry.health?.startsWith('OK') ? 'up' : entry.health ? 'caution' : 'muted', entry.health ? words(entry.health) : '—'), detail);
    return tr;
  }));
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
  if ((provider.attestable ?? []).length && !isRevoked) cell.append(attestControl(provider));
  return cell;
}

// Founder attestation for purposes the provider's published terms leave to the account holder (issue #105: Alpaca
// retain/derive). The full statement is shown before confirming; the server accepts it from the TV itself only.
const STATEMENTS = {
  'alpaca-iex': 'Founder attestation: keeping my own Alpaca IEX market data on this private Genesis host and deriving private charts and signals from it is personal, non-commercial use under my Alpaca market data terms. Nothing is redistributed, shared or sent to AI models.',
};
function attestControl(provider) {
  const wrap = node('div', 'attest-control');
  const statement = STATEMENTS[provider.id] ?? `Founder attestation: ${provider.attestable.join(' and ')} of ${provider.name} data on this private host is within my own account terms; nothing is redistributed.`;
  const button = node('button', 'chip', `Attest ${provider.attestable.join(' + ')}`);
  button.type = 'button';
  button.setAttribute('aria-label', `Attest ${provider.attestable.join(' and ')} rights for ${provider.name}`);
  const text = node('small', 'attest-statement', '');
  button.addEventListener('click', async () => {
    if (button.dataset.armed !== '1') {
      button.dataset.armed = '1'; button.textContent = 'Confirm attestation';
      text.textContent = statement;
      setTimeout(() => { button.dataset.armed = ''; button.textContent = `Attest ${provider.attestable.join(' + ')}`; text.textContent = ''; }, 20_000);
      return;
    }
    const response = await fetch('/api/rights/attest', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'rights' },
      body: JSON.stringify({ provider: provider.id, purposes: provider.attestable, statement }) }).catch(() => null);
    const result = response?.ok ? await response.json() : null;
    $('rights-note').textContent = result ? `${provider.name}: attested ${result.attested.join(', ')} · evidence ${String(result.id ?? '').slice(0, 12)}`
      : response?.status === 403 ? 'Attestation is accepted only on the TV itself (local browser or Termius), never from a paired phone.' : 'Attestation not recorded.';
    text.textContent = '';
    button.dataset.armed = '';
  });
  wrap.append(button, text);
  return wrap;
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

let oauth = null;
const OAUTH_TEXT = { NOT_CONFIGURED: 'Not configured on this Terminal', CLIENT_FILE_INVALID: 'Client file invalid', DISCONNECTED: 'Not connected', CONNECTED: 'Connected',
  REFRESH_DUE: 'Refreshing', EXPIRED: 'Expired', NEEDS_RECONNECT: 'Sign in again' };
async function oauthPost(path, body = {}) {
  return fetch(`/api/etoro/oauth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'etoro-oauth' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
}
async function loadOAuth() {
  try {
    const response = await fetch('/api/etoro/oauth/status', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return;
    oauth = await response.json();
    const panel = $('etoro-panel');
    panel.hidden = false;
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    $('etoro-phase').textContent = OAUTH_TEXT[oauth.phase] ?? oauth.phase;
    $('etoro-phase').className = `status-pill ${oauth.phase === 'CONNECTED' ? '' : 'warning'}`;
    const parts = [];
    if (oauth.phase === 'CONNECTED') parts.push(`Token expires in ${Math.round(oauth.expiresInSeconds / 60)} min${oauth.expiryAssumed ? ' (assumed: eToro sent no expiry)' : ''}${oauth.canRefresh ? ' · refreshes automatically' : ' · no refresh token'}`);
    if (oauth.lastError) parts.push(`Last error: ${oauth.lastError}`);
    parts.push(`Stream: ${oauth.streaming}`);
    parts.push(`Not yet verified against eToro's documentation: ${oauth.unverified.join('; ')}`);
    $('etoro-detail').textContent = parts.join(' · ');
    $('etoro-connect').hidden = !oauth.configured || oauth.phase === 'CONNECTED' || !local;
    $('etoro-connect-relay').hidden = !oauth.configured || oauth.phase === 'CONNECTED' || !oauth.redirectChoices.includes('relay');
    $('etoro-disconnect').hidden = !(oauth.phase === 'CONNECTED' || oauth.phase === 'REFRESH_DUE');
    $('etoro-complete').hidden = !oauth.configured || oauth.phase === 'CONNECTED';
    if (!local) $('etoro-note').textContent = 'This page is not on the Terminal computer\'s localhost, so the direct button is hidden: eToro\'s registered localhost callback would open on this device. Use the phone or remote option, then paste the response here.';
  } catch { /* the panel stays hidden when the route is unavailable */ }
}
async function connect(redirect) {
  const response = await oauthPost('start', { redirect });
  const result = response.ok ? await response.json() : { error: 'REQUEST_FAILED' };
  if (result.error) { $('etoro-detail').textContent = `Could not start: ${result.error}`; return; }
  window.location.assign(result.url);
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
  void loadOAuth();
  setInterval(() => { if (!document.hidden) void loadOAuth(); }, 30_000);
  $('etoro-connect').addEventListener('click', () => void connect('local'));
  $('etoro-connect-relay').addEventListener('click', () => void connect('relay'));
  $('etoro-disconnect').addEventListener('click', async () => { await oauthPost('disconnect'); await loadOAuth(); });
  $('etoro-complete').addEventListener('submit', async event => {
    event.preventDefault();
    const response = await oauthPost('complete', { response: $('etoro-response').value.trim() });
    const result = response.ok ? await response.json() : { error: 'REQUEST_FAILED' };
    $('etoro-response').value = '';
    $('etoro-detail').textContent = result.connected ? 'Connected.' : `Not connected: ${result.error}`;
    await loadOAuth();
  });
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
      if (tab === 'coverage') {
        try {
          const response = await fetch('/api/intelligence/coverage', { signal: AbortSignal.timeout(5000) });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          coverage = await response.json();
        } catch (error) { $('coverage-note').textContent = `Coverage map unavailable (${error.message}).`; }
      }
      render();
    });
  }
}
