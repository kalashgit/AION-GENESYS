const $ = id => document.getElementById(id);
const number = value => value == null ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value);
const timestamp = value => value ? new Date(value).toISOString().slice(0, 19).replace('T', ' ') + ' UTC' : '—';

function rows(id, values) {
  const list = $(id);
  list.replaceChildren(...values.map(values => {
    const row = document.createElement('tr');
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  }));
}

export function renderBroker(broker) {
  $('broker-panel').hidden = !broker;
  $('broker-chart-controls').hidden = !broker?.instruments.length;
  if (!broker) return;
  const select = $('broker-instrument');
  const previous = select.value;
  select.replaceChildren(...broker.instruments.map(item => new Option(item.symbol, item.id)));
  if (broker.instruments.some(item => String(item.id) === previous)) select.value = previous;
  else if (broker.instruments.some(item => item.symbol === 'BTC')) select.value = String(broker.instruments.find(item => item.symbol === 'BTC').id);
  $('broker-status').textContent = broker.sources.stream?.status === 'OK' ? 'STREAMING' : broker.sources.rates.status;
  $('broker-health').textContent = Object.entries(broker.sources).map(([name, source]) =>
    `${name}: ${source.status}${source.receivedAt ? ` (${timestamp(source.receivedAt)})` : ''}`).join(' · ') + ` · Evidence ${broker.evidenceHealth ?? 'DISPLAY_ONLY'}`;
  const account = broker.balances?.[0];
  const currency = account?.currency ?? broker.aggregates?.currency ?? '';
  const overview = account || broker.aggregates ? [
    `Account value ${number(account?.accountValue)} ${account?.currency ?? ''}`,
    `Available ${number(account?.available ?? broker.aggregates?.available)} ${currency}`,
    `Equity ${number(broker.aggregates?.equity)} ${broker.aggregates?.currency ?? ''}`,
    `P&L ${number(account?.pnl ?? broker.aggregates?.pnl)} ${currency}`,
  ] : ['Account data unavailable'];
  overview.push(broker.positions ? `${broker.positions.length} direct open positions` : 'Position data unavailable');
  $('broker-overview').textContent = overview.join(' · ');
  const instruments = new Map(broker.instruments.map(item => [item.id, item.symbol]));
  rows('broker-quotes', broker.instruments.map(({ symbol, type, quote, priceSource, hasExpirationDate }) => [
    [symbol, type.replaceAll('_', ' ').toLowerCase(), priceSource, hasExpirationDate ? 'expires' : null].filter(Boolean).join(' · '),
    number(quote?.bid), number(quote?.ask), number(quote?.spread),
    `${timestamp(quote?.sourceAt)}${quote?.transport ? ` · ${quote.transport}` : ''}${quote?.stale ? ' · Stale' : ''}`,
  ]));
  rows('broker-exposures', (broker.aggregates?.instruments ?? []).map(item => [
    instruments.get(item.instrumentId) ?? item.instrumentId,
    ...[item.exposure, item.liquidationValue, item.pnl, item.fees].map(value =>
      value == null ? '—' : `${number(value)} ${broker.aggregates.currency ?? ''}`),
  ]));
  const amount = (value, currency) => value == null ? '—' : `${number(value)} ${currency ?? ''}`.trim();
  rows('broker-positions', (broker.positions ?? []).map(position => [
    `${position.symbol ?? instruments.get(position.instrumentId) ?? position.instrumentId} ${position.side ?? ''}`,
    number(position.units), number(position.entry), amount(position.exposure, position.currency),
    amount(position.liquidationValue, position.currency), amount(position.pnlNative, position.pnlCurrency),
    amount(position.fees, position.currency), number(position.overnightNet),
  ]));
}

$('broker-search').addEventListener('submit', async event => {
  event.preventDefault();
  const list = $('broker-search-results');
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  try {
    const params = new URLSearchParams({ query: $('broker-keyword').value });
    const response = await fetch(`/api/broker/search?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error();
    const matches = await response.json();
    list.replaceChildren(...matches.map(item => {
      const row = document.createElement('li');
      row.textContent = `${item.symbol} · ${item.name}${item.type ? ` · ${item.type}` : ''}`;
      return row;
    }));
    if (!matches.length) list.textContent = 'No matching broker instruments.';
  } catch {
    list.textContent = 'Broker search is unavailable.';
  } finally {
    button.disabled = false;
  }
});
