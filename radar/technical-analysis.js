import { setTimeout as delay } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { appendEvidence, evidenceId } from './evidence.js';
import { hash, transaction } from './store.js';
import { providerRights } from './provider-rights.js';
import { coinbaseSourceId, sentinelMarketView, sentinelFrames } from './sentinel-live.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { historicalFrames } from './coinbase-history.js';
import { analyzeStructure } from './market-structure.js';
import { priceScenarios } from './price-scenarios.js';
import { EQUITY_BARS } from './equity-bars.js';

const EQUITY_INSTRUMENT = /^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z])?\.IEX$/;

const root = fileURLToPath(new URL('../', import.meta.url));
const program = 'scripts.terminal_market_analysis';

const TRADE_CAP = 250_000;
// Coinbase trades in [fromSec, toSec), deduplicated by trade id; 'CAPPED' when the window is too large to read.
export function windowTrades(db, instrument, fromSec, toSec) {
  const range = [new Date(fromSec * 1000).toISOString(), new Date(toSec * 1000).toISOString()];
  const n = db.prepare(`SELECT count(*) AS n FROM evidence WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION' AND event_at>=? AND event_at<?`)
    .get(coinbaseSourceId, instrument, ...range).n;
  if (n > TRADE_CAP) return 'CAPPED';
  const seen = new Map();
  for (const row of db.prepare(`SELECT body FROM evidence WHERE source_id=? AND instrument=? AND kind='MARKET_OBSERVATION' AND event_at>=? AND event_at<?`)
    .all(coinbaseSourceId, instrument, ...range)) {
    const t = JSON.parse(row.body);
    if (!seen.has(t.id)) seen.set(t.id, { price: Number(t.price), size: Number(t.size) });
  }
  return [...seen.values()];
}

export function createTechnicalAnalysis(python) {
  let running = false;
  const cache = new Map();
  return async (db, instrument, interval, series, basis = 'COINBASE_TRADE_LAST') => {
    const broker = basis === 'ETORO_BID';
    const historical = basis === 'EXCHANGE_REST_OHLC';
    // Issue #105: IEX trade-derived equity bars, regular session only (no extended-hours mixing).
    const equity = basis === 'ALPACA_IEX_TRADE_LAST';
    const valid = broker ? Number.isSafeInteger(instrument) && instrument > 0 && Array.isArray(series) :
      equity ? EQUITY_INSTRUMENT.test(String(instrument)) && Array.isArray(series) :
        SENTINEL_PRODUCTS.includes(instrument) && (historical ? Array.isArray(series) : basis === 'COINBASE_TRADE_LAST');
    if (!valid || !(historical ? historicalFrames : equity ? EQUITY_BARS.frames : sentinelFrames).includes(interval)) throw new TypeError('Invalid market selection');
    if (equity) series = series.filter(bar => bar.session === 'REGULAR' || bar.session === 'DAY');
    const bars = series ?? sentinelMarketView(db, instrument, interval);
    if (!bars.length) return null;
    const key = `${basis}/${instrument}/${interval}`;
    const identity = JSON.stringify(bars.map(bar => historical || broker || equity
      ? [bar.start_ts, bar.open, bar.high, bar.low, bar.close, broker ? null : bar.volume] : [bar.start_ts, bar.revision]));
    const previous = cache.get(key);
    if (previous?.identity === identity) return previous.result;
    if (running) throw new Error('ANALYSIS_BUSY');
    running = true;
    try {
      const result = await new Promise((resolve, reject) => {
        const child = spawn(python, ['-m', program], {
          cwd: root, env: { LC_ALL: 'C.UTF-8', OPENBLAS_NUM_THREADS: '1' },
          stdio: ['pipe', 'pipe', 'ignore'], timeout: 8000, killSignal: 'SIGKILL',
        });
        let output = '';
        child.stdout.setEncoding('utf8').on('data', chunk => {
          output += chunk;
          if (output.length > 500_000) child.kill('SIGKILL');
        });
        child.once('error', reject);
        child.stdin.on('error', reject);
        child.once('close', code => {
          if (code !== 0) return reject(new Error('ANALYSIS_UNAVAILABLE'));
          try { resolve(JSON.parse(output)); }
          catch { reject(new Error('ANALYSIS_OUTPUT_INVALID')); }
        });
        child.stdin.end(JSON.stringify({
          interval, marketClass: broker || equity ? 'SESSION_UNVERIFIED' : 'CONTINUOUS_CRYPTO',
          bars: bars.map(({ start_ts, open, high, low, close, volume }) => ({
            start_ts, open, high, low, close, volume: broker ? null : volume,
          })),
        }));
      });
      // Structure, setup lifecycle and conditional scenarios use the same closed bars the worker saw.
      const trades = basis === 'COINBASE_TRADE_LAST' ? (from, to) => windowTrades(db, instrument, from, to) : null;
      const structureAnalysis = analyzeStructure(bars, result?.patterns ?? [], { trades });
      const scoped = result ? { ...result, basis, structureAnalysis, scenarios: priceScenarios(bars, structureAnalysis) } : result;
      cache.set(key, { identity, result: scoped });
      return scoped;
    } finally {
      running = false;
    }
  };
}

const evidenceKind = 'TECHNICAL_OBSERVATION';
const producerVersion = 'GenesisMarketAnalysis/4';
const liveFrames = [15, 60, 300, 900, 3600];

export async function captureTechnicalObservation(db, analyze, instrument, timeframe, signal, clock = Date.now) {
  if (signal?.aborted || !providerRights(coinbaseSourceId, 'derive', instrument).allowed) return false;
  const bars = sentinelMarketView(db, instrument, timeframe, true);
  if (bars.length < 5) return false;
  const ids = bars.map(bar => bar.evidenceId);
  const key = [instrument, timeframe, hash(JSON.stringify(ids)), producerVersion];
  const id = evidenceId(evidenceKind, coinbaseSourceId, key);
  if (db.prepare('SELECT 1 FROM evidence WHERE id=?').get(id)) return false;
  const result = await analyze(db, instrument, timeframe, bars);
  const latest = bars.at(-1);
  if (signal?.aborted || !result || result.asOfBar !== latest.start_ts || result.intervalSeconds !== timeframe ||
      result.candlesUsed < 5 || result.candlesUsed > bars.length || result.incremental.at(-1)?.time !== latest.start_ts) return false;
  const cutoffMs = clock();
  const barEndMs = (latest.start_ts + timeframe) * 1000;
  if (barEndMs > cutoffMs) return false;
  const time = new Date(cutoffMs).toISOString();
  const lastFeatures = result.incremental.at(-1);
  const low = result.structure.priorLow, high = result.structure.priorHigh;
  const rsi = result.indicators.RSI?.real ?? null;
  const state = low !== null && latest.close < low ? 'BREAKDOWN' :
    high !== null && latest.close > high ? 'BREAKOUT' : 'WITHIN_OR_WARMING_RANGE';
  const sample = bars.slice(-result.candlesUsed);
  const rollingRange = window => window.reduce((sum, bar) => sum + (bar.high - bar.low) / bar.close, 0) / window.length;
  const priorRange = sample.length >= 20 ? rollingRange(sample.slice(-20, -5)) : null;
  const volatilityRatio = priorRange > 0 ? rollingRange(sample.slice(-5)) / priorRange : null;
  const momentumPct = sample.length >= 6 ? (latest.close / sample.at(-6).close - 1) * 100 : null;
  const marketStructure = {
    timeframe, barEndMs, state, support: low, resistance: high,
    sma5: lastFeatures.SMA5, ema5: lastFeatures.EMA5, rsi,
    trend: lastFeatures.EMA5 > lastFeatures.SMA5 ? 'EMA_ABOVE_SMA' :
      lastFeatures.EMA5 < lastFeatures.SMA5 ? 'EMA_BELOW_SMA' : 'AVERAGES_EQUAL',
    momentumPct, volatilityRatio,
    volatility: volatilityRatio === null ? 'WARMING' : volatilityRatio > 1.5 ? 'EXPANDING' :
      volatilityRatio < 2 / 3 ? 'CONTRACTING' : 'NEAR_RECENT_RANGE',
    atr: result.indicators.ATR?.real ?? null,
    patternIds: result.patterns.filter(pattern => pattern.time === latest.start_ts).map(pattern => pattern.key),
    basis: 'COINBASE_TRADE_LAST', quality: 'PROVISIONAL',
  };
  return transaction(db, () => {
    if (db.prepare('SELECT 1 FROM evidence WHERE id=?').get(id)) return false;
    appendEvidence(db, {
      kind: evidenceKind, source: coinbaseSourceId, key, instrument,
      eventAt: new Date(barEndMs).toISOString(), receivedAt: time, processedAt: time,
      producerVersion, rightsProfile: 'coinbase-founder-private-deterministic/1', lineage: ids.slice(-result.candlesUsed),
      body: { marketStructure, taLibVersion: result.taLibVersion, talippVersion: result.talippVersion },
    });
    return true;
  });
}

export async function runTechnicalObservations(db, analyze, signal, runtime) {
  const tasks = liveFrames.flatMap(timeframe => SENTINEL_PRODUCTS.map(instrument => [instrument, timeframe]));
  let next = 0;
  while (!signal.aborted) {
    const [instrument, timeframe] = tasks[next];
    next = (next + 1) % tasks.length;
    if (!runtime.storagePressure) {
      try {
        await captureTechnicalObservation(db, analyze, instrument, timeframe, signal);
      } catch {
        // The next pass retries analysis without delaying market ingestion.
      }
    }
    try { await delay(4000, undefined, { signal }); }
    catch (error) { if (error.name !== 'AbortError') throw error; }
  }
}
