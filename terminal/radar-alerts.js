// Alert inbox and official calendar pages, built from the existing outbox, receipts, releases and attention history.
const $ = id => document.getElementById(id);
const CODES = { 'federal-reserve': 'FED', 'sec-press': 'SEC', 'ecb-releases': 'ECB', 'bea-releases': 'BEA', 'bls-indicators': 'BLS', 'bls-calendar': 'BLS' };
let snapshot;
let attention;
let filter = 'all';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function when(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  return $('calendar-tz').value === 'local'
    ? `${date.toLocaleString(undefined, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })} local`
    : `${date.toISOString().slice(5, 16).replace('T', ' ')} UTC`;
}

async function acknowledge(kind, rowId, button) {
  button.disabled = true;
  try {
    const response = await fetch('/api/alerts/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'alert-receipt' },
      body: JSON.stringify({ kind, row_id: rowId, action: 'acknowledge' }), signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    $('refresh').click();
  } catch (error) { button.disabled = false; button.textContent = `Retry (${error.message})`; }
}

function items() {
  const list = [];
  for (const episode of snapshot?.episodes ?? []) {
    if (!episode.rights_tag?.display) continue;
    list.push({ at: episode.recorded_at ?? episode.observed_at, kind: 'episode', rowId: episode.row_id, unread: Boolean(episode.pending_outbox ?? episode.outbox), urgent: false,
      title: `${episode.instrument} · Sentinel episode ${episode.status} · r${episode.revision}`, detail: `Move ${Number(episode.price_change_pct ?? 0).toFixed(2)}% at revision; provisional`, suppressed: [] });
  }
  for (const event of snapshot?.events ?? []) {
    if (!event.rights_tag?.display) continue;
    list.push({ at: event.recorded_at ?? event.published_at, kind: 'event', rowId: event.row_id, unread: Boolean(event.pending_outbox ?? event.outbox), urgent: false,
      title: `${CODES[event.source_id] ?? event.source_id} · ${event.summary}`, detail: `Published ${when(event.published_at)} · first received ${when(event.recorded_at)}`, suppressed: [] });
  }
  for (const entry of [...(attention?.ranked ?? []), ...(attention?.ineligible ?? [])]) {
    for (const history of entry.history ?? []) {
      if (history.change === 'INITIAL_STATE' || history.change === 'STATE_CHANGE' && !history.urgentCandidate) continue;
      list.push({ at: history.recordedAt, kind: 'attention', urgent: Boolean(history.interrupt), unread: false, suppressed: history.suppressed ?? [],
        title: `${entry.instrument} · attention ${history.change.toLowerCase().replaceAll('_', ' ')} · ${history.tier.toLowerCase()}`,
        detail: `${history.phase ? history.phase.toLowerCase().replaceAll('_', ' ') : ''}${history.firstDetectedAt ? ` · detection ${when(history.firstDetectedAt)}` : ''} · revision ${history.revision}` });
    }
  }
  return list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

function renderInbox() {
  const all = items();
  const shown = all.filter(item => filter === 'all' || (filter === 'urgent' && item.urgent) || (filter === 'unread' && item.unread) || (filter === 'suppressed' && item.suppressed.length));
  $('alert-unread').textContent = `${all.filter(item => item.unread).length} unread`;
  $('alert-list').replaceChildren(...(shown.length ? shown.slice(0, 60).map(item => {
    const li = node('li', `alert-item${item.unread ? ' unread' : ''}`);
    const badge = node('span', `status-pill ${item.urgent ? 'warning' : 'subtle'}`, item.urgent ? 'Urgent' : 'Observational');
    li.append(badge, node('b', '', item.title), node('small', '', `${when(item.at)} · ${item.detail}${item.suppressed.length ? ` · suppressed: ${item.suppressed.join(', ')}` : ''}`));
    if (item.unread && item.rowId) {
      const button = node('button', 'button', 'Acknowledge');
      button.type = 'button';
      button.addEventListener('click', () => acknowledge(item.kind, item.rowId, button));
      li.append(button);
    }
    return li;
  }) : [node('li', 'alert-item empty', filter === 'all' ? 'No alerts recorded.' : `No ${filter} alerts.`)]));
}

function renderCalendar() {
  const calendar = snapshot?.economicCalendar;
  const scheduled = (calendar?.events ?? []).map(event => ({ at: event.scheduledAt, label: event.title, source: calendar.publisher, state: event.status === 'SCHEDULED' ? 'Scheduled' : event.status.toLowerCase(), assets: [] }));
  const released = (snapshot?.events ?? []).filter(event => event.rights_tag?.display).map(event => ({ at: event.published_at, received: event.recorded_at, label: event.summary,
    source: CODES[event.source_id] ?? event.source_id, state: event.revision > 1 ? `Released · revision ${event.revision}` : 'Released', assets: event.instrument_tags ?? [], url: event.url }));
  const rows = [...scheduled, ...released].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const blsSource = (snapshot?.sources ?? []).find(source => source.id === 'bls-calendar');
  $('calendar-page-status').textContent = calendar ? `Scheduled entries from ${calendar.publisher}; releases from the official feeds.`
    : snapshot?.mode === 'LIVE_INTELLIGENCE' ? `Scheduled calendar unavailable${blsSource?.error ? `: BLS schedule returned ${blsSource.error}` : ''}. Released official items are listed below.` : 'Fixture mode: owned release fixtures only.';
  $('calendar-timeline').replaceChildren(...rows.slice(0, 80).map(row => {
    const li = node('li', 'timeline-item');
    const head = node('div', 'timeline-head');
    head.append(node('time', '', when(row.at)), node('span', 'status-pill subtle', row.state), node('span', 'count-tag', row.source));
    li.append(head, node('b', '', row.label));
    const meta = [row.received ? `first received ${when(row.received)}` : '', row.assets.length ? `assets: ${row.assets.join(', ')}` : 'affected assets not tagged'].filter(Boolean).join(' · ');
    li.append(node('small', '', meta));
    return li;
  }));
}

function render() { if (snapshot) { renderInbox(); renderCalendar(); } }

export function initAlerts() {
  document.addEventListener('genesis:snapshot', event => { snapshot = event.detail; render(); });
  document.addEventListener('genesis:attention', event => { attention = event.detail; render(); });
  $('calendar-tz').addEventListener('change', render);
  for (const button of $('alert-filter').querySelectorAll('button')) {
    button.addEventListener('click', () => {
      filter = button.dataset.filter;
      for (const sibling of button.parentElement.children) { sibling.classList.toggle('active', sibling === button); sibling.setAttribute('aria-pressed', String(sibling === button)); }
      renderInbox();
    });
  }
}
