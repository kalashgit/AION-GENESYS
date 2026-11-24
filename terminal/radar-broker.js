const $ = id => document.getElementById(id);
const number = value => value == null ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value);
const timestamp = value => value ? new Date(value).toISOString().slice(0, 19).replace('T', ' ') + ' UTC' : '—';
const eligibilityStatus = (label, flag) => flag === true ? `${label} allowed` : flag === false ? `${label} unavailable` : `${label} unknown`;
const costLabels = { markup: 'Markup', marketSpread: 'Market spread', transactionFee: 'Transaction fee',
  overnightFee: 'Overnight financing', overWeekendFee: 'Weekend financing', sdrt: 'Stamp duty reserve tax' };
let brokerWatchlist = [];
let coreInstruments = new Set();
let watchKey;

function watchButton(item, action) {
  const button = document.createElement('button');
  button.className = 'button';
  button.type = 'button';
  button.textContent = action === 'FOLLOW' ? 'Watch' : 'Remove';
  button.setAttribute('aria-label', `${button.textContent} ${item.symbol}`);
  button.addEventListener('click', async () => {
    const status = $('broker-watch-status');
    status.hidden = false;
    button.disabled = true;
    try {
      const response = await fetch('/api/broker/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-radar-action': 'broker-watch' },
        body: JSON.stringify({ id: item.id, symbol: item.symbol, action }),
        signal: AbortSignal.timeout(10_000),
      });
      const result = await response.json();
      if (!response.ok) {
        status.textContent = result.error === 'WATCHLIST_FULL' ? 'The additional watchlist is full.'
          : result.error === 'INSTRUMENT_IDENTITY_MISMATCH' ? 'eToro did not verify this instrument.' : 'Watchlist update is unavailable.';
        return;
      }
      renderWatchlist(result.watchlist);
      status.textContent = action === 'FOLLOW' ? `${item.symbol} saved to the Terminal watchlist.` : `${item.symbol} removed.`;
    } catch {
      status.textContent = 'Watchlist update is unavailable.';
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

function renderWatchlist(watchlist) {
  brokerWatchlist = watchlist;
  const key = JSON.stringify(watchlist);
  if (key === watchKey) return;
  watchKey = key;
  const list = $('broker-watchlist');
  list.hidden = !watchlist.length;
  list.replaceChildren(...watchlist.map(item => {
    const row = document.createElement('li');
    row.append(item.available ? `${item.symbol} · ` : `${item.symbol} · awaiting verified metadata · `, watchButton(item, 'UNFOLLOW'));
    return row;
  }));
}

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
  coreInstruments = new Set(broker.instruments.filter(item => !item.additional).map(item => item.id));
  renderWatchlist(broker.watchlist ?? []);
  const select = $('broker-instrument');
  const previous = select.value;
  select.replaceChildren(...broker.instruments.map(item => new Option(item.symbol, item.id)));
  if (broker.instruments.some(item => String(item.id) === previous)) select.value = previous;
  else if (broker.instruments.some(item => item.symbol === 'BTC')) select.value = String(broker.instruments.find(item => item.symbol === 'BTC').id);
  const costInstrument = $('broker-cost-instrument');
  const currentIds = Array.from(costInstrument.options, option => option.value).join(',');
  if (currentIds !== broker.instruments.map(instrument => instrument.id).join(',')) {
    const previousCostInstrument = costInstrument.value;
    costInstrument.replaceChildren(...broker.instruments.map(instrument => new Option(instrument.symbol, instrument.id)));
    costInstrument.value = broker.instruments.some(instrument => String(instrument.id) === previousCostInstrument)
      ? previousCostInstrument : select.value;
  }
  $('broker-cost-estimate').hidden = !broker.instruments.length;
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
  rows('broker-quotes', broker.instruments.map(({ symbol, type, quote, priceSource, hasExpirationDate, eligibility }) => [
    [symbol, type.replaceAll('_', ' ').toLowerCase(), priceSource, hasExpirationDate ? 'expires' : null].filter(Boolean).join(' · '),
    number(quote?.bid), number(quote?.ask), number(quote?.spread),
    `${timestamp(quote?.sourceAt)}${quote?.transport ? ` · ${quote.transport}` : ''}${quote?.stale ? ' · Stale' : ''}`,
    eligibility ? `${eligibilityStatus('Open', eligibility.canOpen)} · ${eligibilityStatus('Close', eligibility.canClose)}` : '—',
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
      if (!coreInstruments.has(item.id) && !brokerWatchlist.some(watched => watched.id === item.id)) {
        row.append(' ', watchButton(item, 'FOLLOW'));
      }
      return row;
    }));
    if (!matches.length) list.textContent = 'No matching broker instruments.';
  } catch {
    list.textContent = 'Broker search is unavailable.';
  } finally {
    button.disabled = false;
  }
});

$('broker-cost-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const params = new URLSearchParams(new FormData(form));
  params.set('currency', params.get('currency').toUpperCase());
  const list = $('broker-cost-items');
  const status = $('broker-cost-status');
  const button = form.querySelector('button');
  button.disabled = true;
  list.replaceChildren();
  status.textContent = 'Requesting an eToro estimate…';
  try {
    const response = await fetch(`/api/broker/costs?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error();
    const result = await response.json();
    status.textContent = `${result.symbol} · ${result.direction} · ${number(result.amount)} ${result.currency} · leverage ${result.leverage}× · eToro estimate at ${timestamp(result.updatedAt)}`;
    list.replaceChildren(...result.costs.map(item => {
      const row = document.createElement('li');
      row.textContent = `${costLabels[item.costType]} · ${number(item.value)} ${item.currency}`;
      return row;
    }));
    if (!result.costs.length) status.append(' · No cost components returned');
  } catch {
    status.textContent = 'eToro cost estimate is unavailable.';
  } finally {
    button.disabled = false;
  }
});
