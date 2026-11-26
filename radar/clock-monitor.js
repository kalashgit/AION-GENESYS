// S02 clock uncertainty: Genesis measures this host's clock against Coinbase's public time endpoint (the fixed REST origin
// the backfill already uses; read-only, no key) with an NTP-style round trip, records each measurement as evidence and
// reports it. It never rewrites a receipt time and never changes the intake tolerance at run time: the tolerance stays a
// versioned constant so a replay applies exactly the rule the live run applied.
//
// behindMs > 0 means the host clock is behind the provider (provider timestamps look "from the future" by that much);
// uncertaintyMs is half the round trip of the best (shortest) sample.
import { appendEvidence, ownedRightsProfile } from './evidence.js';
import { transaction } from './store.js';
import { HOST_CLOCK_TOLERANCE_MS } from './clock-tolerance.js';

export const CLOCK_MONITOR = Object.freeze({
  version: 'genesis-clock-monitor/1', url: 'https://api.exchange.coinbase.com/time', firstMs: 10_000, everyMs: 300_000,
  timeoutMs: 5000, burst: 3, warnShare: 0.6, aheadLimitMs: 10_000,
});
const C = CLOCK_MONITOR;
const iso = ms => new Date(ms).toISOString();

export function estimateOffset(samples) {
  const valid = (samples ?? []).filter(s => Number.isFinite(s.t0) && Number.isFinite(s.t1) && Number.isFinite(s.providerMs) && s.t1 >= s.t0);
  if (!valid.length) return null;
  const best = valid.reduce((a, b) => (b.t1 - b.t0 < a.t1 - a.t0 ? b : a));
  return { behindMs: Math.round(best.providerMs - (best.t0 + best.t1) / 2), uncertaintyMs: Math.ceil((best.t1 - best.t0) / 2), samples: valid.length };
}

// OK, NEAR_TOLERANCE (worst case above 60% of the bound), EXCEEDS_TOLERANCE (provider times can be refused),
// HOST_AHEAD (host so far ahead that fresh provider times look stale), UNMEASURED.
export function clockState(estimate, toleranceMs = HOST_CLOCK_TOLERANCE_MS) {
  if (!estimate) return 'UNMEASURED';
  const behindWorst = estimate.behindMs + estimate.uncertaintyMs;
  if (behindWorst > toleranceMs) return 'EXCEEDS_TOLERANCE';
  if (-estimate.behindMs - estimate.uncertaintyMs > C.aheadLimitMs) return 'HOST_AHEAD';
  if (Math.abs(estimate.behindMs) + estimate.uncertaintyMs > toleranceMs * C.warnShare) return 'NEAR_TOLERANCE';
  return 'OK';
}

export function createClockMonitor({ db, fetchImpl = fetch, clock = Date.now } = {}) {
  let latest = null;
  async function measure(signal) {
    const samples = [];
    let error = null;
    for (let i = 0; i < C.burst; i += 1) {
      try {
        const timeout = AbortSignal.timeout(C.timeoutMs);
        const t0 = clock();
        const response = await fetchImpl(C.url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, headers: { Accept: 'application/json' } });
        if (!response.ok) { error = `HTTP_${response.status}`; continue; }
        const body = await response.json();
        const t1 = clock();
        const providerMs = typeof body?.iso === 'string' ? Date.parse(body.iso) : Number.isFinite(body?.epoch) ? Math.round(body.epoch * 1000) : NaN;
        if (Number.isFinite(providerMs)) samples.push({ t0, t1, providerMs }); else error = 'INVALID_TIME';
      } catch (failure) {
        if (signal?.aborted) return latest;
        error = failure?.name === 'TimeoutError' ? 'TIMEOUT' : 'UNAVAILABLE';
      }
    }
    const estimate = estimateOffset(samples);
    const measuredMs = clock();
    if (!estimate) { latest = { ...(latest ?? {}), state: latest?.state ?? 'UNMEASURED', lastError: error, lastAttemptAt: iso(measuredMs) }; return latest; }
    latest = { model: C.version, reference: C.url, ...estimate, toleranceMs: HOST_CLOCK_TOLERANCE_MS, state: clockState(estimate),
      measuredAt: iso(measuredMs), lastError: null };
    if (db) {
      try {
        transaction(db, () => appendEvidence(db, { kind: 'HOST_CLOCK_OBSERVATION', source: 'genesis-host', key: [latest.measuredAt],
          receivedAt: latest.measuredAt, processedAt: latest.measuredAt, producerVersion: C.version, rightsProfile: ownedRightsProfile,
          body: { ...latest, note: 'Host clock minus provider clock by NTP-style round trip; receipt times are never adjusted.' } }));
      } catch { /* storage pressure: the measurement is still reported, only not retained */ }
    }
    return latest;
  }
  async function run(signal) {
    const wait = ms => new Promise(resolve => { const t = setTimeout(resolve, ms); signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true }); });
    await wait(C.firstMs);
    while (!signal?.aborted) {
      await measure(signal);
      await wait(C.everyMs);
    }
  }
  return { measure, run, status: () => latest ?? { state: 'UNMEASURED', model: C.version } };
}
