import { setTimeout as delay } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { appendEvidence, evidenceId } from './evidence.js';
import { hash, transaction } from './store.js';
import { providerRights } from './provider-rights.js';
import { coinbaseSourceId, sentinelMarketView, sentinelFrames } from './sentinel-live.js';
import { SENTINEL_PRODUCTS } from '../terminal/sentinel-core.js';
import { historicalFrames } from './coinbase-history.js';
import { analyzeStructure, atrSeries, contiguousTail } from './market-structure.js';
import { bollingerSeries, detectStructurePatterns, rsiSeries } from './pattern-structures.js';
import { VWAP_ANCHORS, analyzeIntelligence } from './market-intelligence.js';
import { detectSessionPatterns } from './session-patterns.js';
import { detectGuideConventions } from './guide-conventions.js';
import { alternativeCharts } from './alternative-charts.js';
import { instrumentProfile, routeAndScore } from './regime-routing.js';
import { priceScenarios } from './price-scenarios.js';
import { EQUITY_BARS } from './equity-bars.js';
import { DEVELOPMENT_MARKET } from './development-market.js';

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

// Python-free analysis for hosts without TA-Lib (the founder's Termux TV): the same result shape with indicators
// computed in JS, labelled GENESIS_JS so the UI never presents it as TA-Lib or talipp output.
export function jsMarketAnalysis(input, interval, marketClass) {
  const { bars } = contiguousTail(input);
  if (bars.length < 5) return null;
  const closes = bars.map(bar => bar.close);
  const last = values => { const v = values.at(-1); return Number.isFinite(v) ? v : null; };
  const band = bollingerSeries(closes).at(-1);
  const incremental = [];
  let ema = null;
  for (let i = 0; i < bars.length; i += 1) {
    const sma = i >= 4 ? closes.slice(i - 4, i + 1).reduce((a, b) => a + b, 0) / 5 : null;
    ema = i === 4 ? sma : i > 4 ? ema + (2 / 6) * (closes[i] - ema) : null; // talipp convention: seeded by SMA5
    incremental.push({ time: bars[i].start_ts, SMA5: sma, EMA5: ema });
  }
  const prior = bars.slice(-21, -1);
  return { schema: 'GenesisMarketAnalysis/1', engine: 'GENESIS_JS', asOfBar: bars.at(-1).start_ts, candlesUsed: bars.length,
    taLibVersion: null, talippVersion: null, intervalSeconds: interval, marketClass,
    volumeAvailable: bars.every(bar => Number.isFinite(bar.volume)),
    indicators: { RSI: { real: last(rsiSeries(closes)) }, ATR: { real: last(atrSeries(bars)) },
      ...(band ? { BBANDS: { upperband: band.upper, middleband: band.middle, lowerband: band.lower } } : {}) },
    structure: { priorHigh: prior.length === 20 ? Math.max(...prior.map(bar => bar.high)) : null, priorLow: prior.length === 20 ? Math.min(...prior.map(bar => bar.low)) : null },
    incremental: incremental.slice(-80), patterns: [], registry: [] };
}

export function createTechnicalAnalysis(python) {
  let running = false;
  const cache = new Map();
  return async (db, instrument, interval, series, basis = 'COINBASE_TRADE_LAST') => {
    const broker = basis === 'ETORO_BID';
    const historical = basis === 'EXCHANGE_REST_OHLC';
    // Issue #105: IEX trade-derived equity bars, regular session only (no extended-hours mixing).
    const equity = basis === 'ALPACA_IEX_TRADE_LAST';
    const development = basis === 'DEVELOPMENT_SYNTHETIC';
    const developmentSession = development && !/-USD\.SIM$/.test(String(instrument));
    const valid = development ? /^[A-Z][A-Z0-9-]{0,9}\.SIM$/.test(String(instrument)) && Array.isArray(series) :
      broker ? Number.isSafeInteger(instrument) && instrument > 0 && Array.isArray(series) :
      equity ? EQUITY_INSTRUMENT.test(String(instrument)) && Array.isArray(series) :
        SENTINEL_PRODUCTS.includes(instrument) && (historical ? Array.isArray(series) : basis === 'COINBASE_TRADE_LAST');
    if (!valid || !(development ? DEVELOPMENT_MARKET.frames : historical ? historicalFrames : equity ? EQUITY_BARS.frames : sentinelFrames).includes(interval)) throw new TypeError('Invalid market selection');
    if (equity) series = series.filter(bar => bar.session === 'REGULAR' || bar.session === 'DAY');
    const bars = series ?? sentinelMarketView(db, instrument, interval);
    if (!bars.length) return null;
    const key = `${basis}/${instrument}/${interval}`;
    const identity = JSON.stringify(bars.map(bar => historical || broker || equity || development
      ? [bar.start_ts, bar.open, bar.high, bar.low, bar.close, broker ? null : bar.volume] : [bar.start_ts, bar.revision]));
    const previous = cache.get(key);
    if (previous?.identity === identity) return previous.result;
    if (running) throw new Error('ANALYSIS_BUSY');
    running = true;
    try {
      const marketClass = broker || equity || developmentSession ? 'SESSION_UNVERIFIED' : 'CONTINUOUS_CRYPTO';
      const result = !python ? jsMarketAnalysis(bars, interval, marketClass) : await new Promise((resolve, reject) => {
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
          interval, marketClass,
          bars: bars.map(({ start_ts, open, high, low, close, volume }) => ({
            start_ts, open, high, low, close, volume: broker ? null : volume,
          })),
        }));
      });
      // Structure, setup lifecycle and conditional scenarios use the same closed bars the worker saw.
      const trades = basis === 'COINBASE_TRADE_LAST' ? (from, to) => windowTrades(db, instrument, from, to) : null;
      // Guide structure, harmonic, tape and combo detectors (S05.01 / T21.04) join the registry patterns.
      const detected = detectStructurePatterns(bars);
      // Gap and opening-range rules need a verified session: US equities (IEX or synthetic .SIM); crypto is continuous.
      const sessionPatterns = detectSessionPatterns(bars, { frame: interval, continuous: !(equity || developmentSession) });
      // Trend strength, structure, liquidity and VWAP on the same bars; VWAP needs real traded volume and a declared anchor.
      const intelligence = analyzeIntelligence(bars, { anchor: equity || developmentSession ? VWAP_ANCHORS.NYSE_REGULAR : VWAP_ANCHORS.UTC_DAY, volumeEligible: !broker });
      // Remaining guide entries (S05.01): candle conventions and TA-Lib mirrors, VWAP pin rejection, alternative-chart signals.
      const { bars: tail } = contiguousTail(bars);
      const vwapByTime = intelligence.vwap?.status === 'OK' ? new Map(intelligence.vwap.series.map(point => [point.time, point.vwap])) : null;
      const conventions = detectGuideConventions(tail, { vwapByTime });
      const alternative = alternativeCharts(tail);
      const merged = [...(result?.patterns ?? []), ...detected.detections, ...sessionPatterns.detections, ...conventions.detections, ...alternative.detections]
        .sort((a, b) => b.time - a.time || a.key.localeCompare(b.key));
      const structureAnalysis = analyzeStructure(bars, merged, { trades });
      // Guide VIII: regime routing on every detection; the uncalibrated guide score on last-bar detections only.
      const references = [...(structureAnalysis?.levels?.levels ?? []).map(level => level.price), intelligence.trend?.ema50,
        intelligence.vwap?.vwap, structureAnalysis?.profile?.poc, structureAnalysis?.profile?.valueAreaLow, structureAnalysis?.profile?.valueAreaHigh];
      const routed = routeAndScore(merged, { bars: tail, trend: intelligence.trend, references });
      const patterns = routed.detections;
      const structurePatterns = { model: detected.model, status: detected.status, counts: detected.counts ?? {}, pivots: detected.pivots ?? 0,
        emerging: [...(detected.emerging ?? []), ...(conventions.emerging ?? [])], session: { model: sessionPatterns.model, status: sessionPatterns.status },
        conventions: { model: conventions.model, status: conventions.status } };
      const scoped = result ? { ...result, patterns, basis, structureAnalysis, structurePatterns, intelligence, scenarios: priceScenarios(bars, structureAnalysis),
        regime: routed.regime, instrumentProfile: instrumentProfile(instrument, { provider: basis }), alternativeCharts: { ...alternative, detections: undefined } } : result;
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
