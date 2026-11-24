import { setTimeout as delay } from 'node:timers/promises';
import { BrokerUnavailable, brokerSymbols, createEtoroClient } from './etoro-client.js';
import { normalizeBrokerQuote } from './etoro-stream.js';
import { hash } from './store.js';

const targetIds = Object.freeze([100000, 100001, 100063, 1137, 1001, 1111, 3000, 27]);
const idList = { instrumentIds: targetIds.join(',') };
const finiteOrNull = value => Number.isFinite(value) ? value : null;
const arrayOrFail = value => {
  if (!Array.isArray(value) || value.length > 4000) throw new BrokerUnavailable('PROVIDER_SHAPE_INVALID');
  return value;
};
const currencyOrNull = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value) ? value : null;

function brokerInstruments(payload) {
  const identities = new Map();
  for (const row of arrayOrFail(payload.instrumentDisplayDatas)) {
    const index = targetIds.indexOf(row.instrumentID);
    const symbol = Object.keys(brokerSymbols)[index];
    if (!symbol || row.symbolFull !== symbol || row.isInternalInstrument === true) continue;
    if (identities.has(row.instrumentID)) throw new BrokerUnavailable('INSTRUMENT_IDENTITY_MISMATCH');
    identities.set(row.instrumentID, {
      id: row.instrumentID, symbol, providerTypeId: row.instrumentTypeID, type: brokerSymbols[symbol],
      name: String(row.instrumentDisplayName ?? symbol).slice(0, 160),
      exchangeId: Number.isSafeInteger(row.exchangeID) && row.exchangeID > 0 ? row.exchangeID : null,
      priceSource: typeof row.priceSource === 'string' ? row.priceSource.slice(0, 100) : null,
      hasExpirationDate: typeof row.hasExpirationDate === 'boolean' ? row.hasExpirationDate : null,
    });
  }
  return identities;
}

function brokerRates(payload, instruments, now) {
  const quotes = new Map();
  for (const { instrumentID, bid, ask, date } of arrayOrFail(payload.rates)) {
    if (quotes.has(instrumentID)) throw new BrokerUnavailable('INSTRUMENT_IDENTITY_MISMATCH');
    const quote = normalizeBrokerQuote(bid, ask, date, now);
    if (instruments.has(instrumentID) && quote) quotes.set(instrumentID, { ...quote, transport: 'REST' });
  }
  return quotes;
}

function balances(data) {
  return arrayOrFail(data.balances)
    .filter(row => row.accountType === 'Trading' && row.subType !== 'subAccount')
    .map(row => ({
      currency: currencyOrNull(row.currency), accountValue: finiteOrNull(row.balance),
      available: finiteOrNull(row.equityDetails?.available), pnl: finiteOrNull(row.equityDetails?.currentPNL),
    }));
}

function positions(data) {
  return arrayOrFail(data.clientPortfolio?.positions)
    .map(row => ({
      instrumentId: row.instrumentID, side: typeof row.isBuy === 'boolean' ? (row.isBuy ? 'LONG' : 'SHORT') : null,
      units: finiteOrNull(row.units), entry: finiteOrNull(row.openRate), fees: finiteOrNull(row.totalFees),
    }));
}

function positionBreakdown(data) {
  const currency = currencyOrNull(data.accountCurrency);
  return {
    currency,
    positions: arrayOrFail(data.instruments).flatMap(instrument => arrayOrFail(instrument.positions).map(position => {
      if (position.instrumentId !== instrument.instrumentId || position.symbol !== instrument.symbol ||
        !Number.isSafeInteger(position.instrumentId) || position.instrumentId < 1) {
        throw new BrokerUnavailable('INSTRUMENT_IDENTITY_MISMATCH');
      }
      return {
        instrumentId: instrument.instrumentId, symbol: instrument.symbol, currency,
        side: ['Long', 'Short', 'Buy', 'Sell'].includes(position.direction) ? position.direction.toUpperCase() : null,
        units: finiteOrNull(position.units), entry: finiteOrNull(position.openRate),
        fees: finiteOrNull(position.totalFeesAcctCcy), overnightNet: finiteOrNull(position.overnightFeesAndDividends),
        pnlNative: finiteOrNull(position.pnl), pnlCurrency: currencyOrNull(position.assetCurrency),
        exposure: finiteOrNull(position.currentExposureAcctCcy), liquidationValue: finiteOrNull(position.liquidationValueAcctCcy),
      };
    })),
  };
}

function aggregates(data) {
  return {
    currency: currencyOrNull(data.accountCurrency),
    equity: finiteOrNull(data.accountTotals?.accountTotalValue),
    available: finiteOrNull(data.accountTotals?.accountAvailableCash),
    pnl: finiteOrNull(data.accountTotals?.accountCurrentPnl),
    instruments: arrayOrFail(data.instrumentAggregates).map(row => ({
      instrumentId: row.instrumentId, pnl: finiteOrNull(row.accountCurrencyReturn),
      exposure: finiteOrNull(row.netCurrentExposureAccountCurrency),
      liquidationValue: finiteOrNull(row.liquidationValueAccountCurrency),
      fees: finiteOrNull(row.totalFeesAcctCcy),
    })),
  };
}

export function createBrokerRuntime(credentialFile, options = {}) {
  const read = createEtoroClient(credentialFile, options);
  const clock = options.clock ?? Date.now;
  const results = new Map();
  const lastAttempt = new Map();
  const streamed = new Map();
  const lastCustody = new Map();
  let activeStream;
  let streamStatus = 'WAITING', streamReceivedAt = null;
  let evidenceHealth = options.persistQuotes ? 'WAITING' : 'DISPLAY_ONLY';
  const persistSamples = (quotes, receivedMs) => {
    if (!options.persistQuotes) return;
    const identities = results.get('instruments')?.value ?? new Map();
    const samples = [...quotes.entries()].flatMap(([id, quote]) => {
      if (!identities.has(id) || receivedMs - Date.parse(quote.sourceAt) > 60_000 ||
        receivedMs - (lastCustody.get(id) ?? -Infinity) < 15_000) return [];
      return [{ ...identities.get(id), ...quote }];
    });
    if (!samples.length) return;
    try {
      options.persistQuotes(samples, new Date(receivedMs).toISOString());
      for (const sample of samples) lastCustody.set(sample.id, receivedMs);
      evidenceHealth = 'OK';
    } catch {
      evidenceHealth = 'CUSTODY_UNAVAILABLE';
    }
  };
  const receiveStream = ({ instrumentId, ...quote }, receivedMs) => {
    if (!results.get('instruments')?.value?.has(instrumentId)) return;
    const previous = streamed.get(instrumentId);
    if (previous && (quote.sourceAt < previous.sourceAt ||
      quote.providerRateId && quote.providerRateId === previous.providerRateId)) return;
    streamed.set(instrumentId, quote);
    streamReceivedAt = new Date(receivedMs).toISOString();
    streamStatus = 'OK';
    persistSamples(new Map([[instrumentId, quote]]), receivedMs);
  };
  const setStreamStatus = status => {
    streamStatus = status;
    if (status !== 'SUBSCRIBED') streamed.clear();
  };
  const readTasks = [
    ['instruments', 15 * 60_000, idList, brokerInstruments],
    ['rates', 15_000, idList, data => brokerRates(data, results.get('instruments')?.value ?? new Map(), clock())],
    ['balances', 60_000, { accountTypes: 'Trading', expand: 'equityDetails', includeZeroBalances: 'true' }, balances],
    ['portfolio', 60_000, {}, positions],
    ['positions', 60_000, { positionLevel: 'Normal', orderLevel: 'None', mirrorLevel: 'None' }, positionBreakdown],
    ['aggregates', 60_000, {}, aggregates],
  ];
  const refresh = async signal => {
    for (const [operation, interval, params, normalize] of readTasks) {
      if (signal?.aborted) break;
      const now = clock();
      const retryInterval = results.get(operation)?.status === 'OK' ? interval : Math.min(interval, 30_000);
      if (now - (lastAttempt.get(operation) ?? -Infinity) < retryInterval) continue;
      lastAttempt.set(operation, now);
      try {
        const value = normalize(await read(operation, { signal, params }));
        const receivedAt = new Date(clock()).toISOString();
        results.set(operation, { value, status: 'OK', receivedAt });
        if (operation === 'rates') {
          const receivedMs = Date.parse(receivedAt);
          persistSamples(new Map([...value].filter(([id]) => {
            const quote = streamed.get(id);
            return !quote || receivedMs - Date.parse(quote.sourceAt) > 60_000;
          })), receivedMs);
        }
      } catch (error) {
        const status = error instanceof BrokerUnavailable ? error.code : 'PROVIDER_SHAPE_INVALID';
        const market = operation === 'instruments' || operation === 'rates';
        const transient = /^(?:RATE_LIMITED|PROVIDER_UNAVAILABLE|HTTP_429|HTTP_5\d\d)$/.test(status);
        if (market) {
          candleCache.clear();
          if (!transient) {
            activeStream?.abort();
            streamed.clear();
          }
        }
        const retained = market && transient ? results.get(operation) : null;
        results.set(operation, { value: retained?.value ?? null, receivedAt: retained?.receivedAt ?? null,
          status });
      }
    }
  };
  const candleCache = new Map();
  let historyInFlight = 0;
  let historyWindowStart = 0;
  let historyRequests = 0;
  let searchInFlight = false;
  let lastSearchAt = -Infinity;
  async function runRest(signal) {
    while (!signal.aborted) {
      await refresh(signal);
      try { await delay(5000, undefined, { signal }); }
      catch (error) { if (error.name !== 'AbortError') throw error; }
    }
  }
  async function runStream(signal) {
    let backoff = 5000;
    while (!signal.aborted) {
      const instruments = results.get('instruments')?.value;
      if (instruments?.size) {
        activeStream = new AbortController();
        try {
          const sessionSignal = AbortSignal.any([signal, activeStream.signal]);
          await read.streamRates([...instruments.keys()], sessionSignal, receiveStream, setStreamStatus);
        } catch (error) {
          setStreamStatus(error instanceof BrokerUnavailable ? error.code : 'STREAM_UNAVAILABLE');
        } finally {
          activeStream = null;
        }
        backoff = streamStatus === 'SESSION_REFRESH' ? 5000 : Math.min(backoff * 2, 60_000);
        if (streamStatus === 'STREAM_RATE_LIMITED' || streamStatus === 'STREAM_KEY_PAIR_REQUIRED') backoff = 60_000;
      }
      try { await delay(backoff, undefined, { signal }); }
      catch (error) { if (error.name !== 'AbortError') throw error; }
    }
  }
  return {
    refresh,
    async run(signal) {
      await Promise.all([runRest(signal), runStream(signal)]);
    },
    snapshot() {
      const instruments = results.get('instruments')?.value ?? new Map();
      const quotes = results.get('rates')?.value ?? new Map();
      return {
        provider: 'ETORO', priceBasis: 'BROKER_BID_ASK', evidenceHealth,
        instruments: [...instruments.values()].map(instrument => {
          const latest = streamed.get(instrument.id), rest = quotes.get(instrument.id);
          const quote = latest && (!rest || latest.sourceAt >= rest.sourceAt) ? latest : rest;
          return { ...instrument, quote: quote ? { ...quote, stale: clock() - Date.parse(quote.sourceAt) > 60_000 } : null };
        }),
        balances: results.get('balances')?.value ?? null,
        positions: results.get('positions')?.value?.positions ?? results.get('portfolio')?.value ?? null,
        positionCurrency: results.get('positions')?.value?.currency ?? null,
        aggregates: results.get('aggregates')?.value ?? null,
        sources: { stream: { status: streamStatus === 'OK' && clock() - Date.parse(streamReceivedAt) > 65_000 ? 'STALE' : streamStatus,
          receivedAt: streamReceivedAt }, ...Object.fromEntries(readTasks.map(([name, interval]) => {
          const entry = results.get(name);
          const current = entry?.status === 'OK' && clock() - Date.parse(entry.receivedAt) > 2 * interval ? 'STALE' : entry?.status;
          return [name, { status: current ?? 'WAITING', receivedAt: entry?.receivedAt ?? null }];
        })) },
      };
    },
    async search(query, signal) {
      if (typeof query !== 'string' || !query.trim() || query.length > 100) throw new TypeError('Invalid instrument search');
      const now = clock();
      if (searchInFlight || now - lastSearchAt < 1000) throw new BrokerUnavailable('SEARCH_REQUEST_LIMIT');
      searchInFlight = true;
      lastSearchAt = now;
      try {
        const data = await read('search', { params: { query: query.trim(), limit: '20' }, signal });
        return arrayOrFail(data.results).flatMap(item => {
          if (!Number.isSafeInteger(item.instrumentId) || item.instrumentId < 1 ||
            typeof item.symbol !== 'string' || !/^[\p{L}\p{N} ._^+/:=-]{1,24}$/u.test(item.symbol)) return [];
          return [{ id: item.instrumentId, symbol: item.symbol, name: String(item.displayName ?? item.symbol).slice(0, 160),
            type: typeof item.type === 'string' ? item.type.slice(0, 64) : null }];
        });
      } finally {
        searchInFlight = false;
      }
    },
    async candles(instrumentId, interval, signal) {
      const selected = results.get('instruments')?.value?.get(instrumentId);
      const intervals = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 };
      if (!selected || !Object.hasOwn(intervals, interval)) throw new TypeError('Unknown broker instrument or interval');
      const seconds = intervals[interval];
      const to = Math.floor(clock() / (seconds * 1000)) * seconds * 1000;
      const cacheKey = `${instrumentId}/${interval}`;
      const cached = candleCache.get(cacheKey);
      const now = clock();
      if (cached?.to === to && now - cached.fetchedAt < 60_000) return cached.result;
      if (now - historyWindowStart >= 60_000) {
        historyWindowStart = now;
        historyRequests = 0;
      }
      if (historyInFlight >= 2 || historyRequests >= 16) throw new BrokerUnavailable('HISTORY_REQUEST_LIMIT');
      historyInFlight++;
      historyRequests++;
      let data;
      try {
        data = await read('candles', { id: instrumentId, signal, params: {
          interval, side: 'bid', limit: '150', to: new Date(to).toISOString(), from: new Date(to - 150_000 * seconds).toISOString(),
        } });
      } finally {
        historyInFlight--;
      }
      if (data.instrumentId !== instrumentId || data.symbol !== selected.symbol || data.interval !== interval || data.side !== 'bid') {
        throw new BrokerUnavailable('INSTRUMENT_IDENTITY_MISMATCH');
      }
      const seen = new Set();
      const rows = arrayOrFail(data.results).map(row => {
        const time = Date.parse(row.time);
        const { open, high, low, close, volume } = row;
        if (!Number.isFinite(time) || time >= to || time < to - 150_000 * seconds || time % (1000 * seconds) ||
          !/(Z|[+-]\d\d:\d\d)$/i.test(row.time) || seen.has(time) ||
          ![open, high, low, close].every(Number.isFinite) || low <= 0 || low > Math.min(open, close) || high < Math.max(open, close)) {
          throw new BrokerUnavailable('CANDLE_INVALID');
        }
        seen.add(time);
        return { start_ts: time / 1000, open, high, low, close, volume: volume > 0 ? finiteOrNull(volume) : null };
      }).sort((a, b) => a.start_ts - b.start_ts);
      const result = { instrument: selected, interval_seconds: seconds, basis: 'BROKER_BID',
        candleRevision: hash(JSON.stringify(rows)), candles: rows };
      candleCache.set(cacheKey, { to, fetchedAt: clock(), result });
      return result;
    },
  };
}
