// Issue #105 resource probe on the running Genesis host (the founder's TV): samples /api/alpaca/status and /api/health
// every 15 s and decides whether the equity universe may grow. It reads the runtime's own measurements; it never
// connects to Alpaca itself, so it cannot take the stream connection away from Genesis.
// Usage: node scripts/alpaca-resource-probe.mjs [--minutes=10] [--port=8814] [--out=DIR]
// The envelope below is a predeclared, provisional engineering budget for a 1.7 GiB ARMv7 TV, not a constitution
// target. Every sample must stay inside it during the regular session; a closed market gives INCONCLUSIVE.
/* global process, console */
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const PROBE_ENVELOPE = Object.freeze({
  version: 'alpaca-tv-envelope/1',
  maxRssMiB: 450,             // about a quarter of 1.7 GiB, leaving room for Android, the browser and Termux
  maxMeanCpuPercent: 35,      // process CPU averaged over the run
  maxPeakCpuPercent: 80,
  minFreeStorageMiB: 512,     // the runtime's 128 MiB guard plus headroom
  minSubscribedFraction: 0.95,
  maxReceiptMinusEventP95Ms: 2000, // provider event time to receipt on this host (B1 analogue; unknown clocks are not zero)
  maxRetentionDropped: 0,
  steps: [5, 10, 20, 30],     // expansion sequence; one step per passing probe
});

const arg = (name, fallback) => process.argv.slice(2).find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const minutes = Math.min(240, Math.max(1, Number(arg('minutes', 10)) || 10));
const port = Number(arg('port', process.env.GENESIS_PORT ?? 8814));
const out = resolve(arg('out', join(homedir(), '.local', 'share', 'genesis', 'probes')));
const E = PROBE_ENVELOPE;
const get = async path => (await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(5000) })).json();

const samples = [];
const endAt = Date.now() + minutes * 60_000;
console.error(`Sampling Genesis on port ${port} every 15 s for ${minutes} min…`);
while (Date.now() < endAt) {
  try {
    const status = await get('/api/alpaca/status');
    samples.push({ at: new Date().toISOString(), phase: status.phase, session: status.session?.state, symbols: status.symbols.length,
      trades: status.trades, messages: status.messages, rssMiB: status.resource?.rssMiB ?? null, heapMiB: status.resource?.heapMiB ?? null,
      cpuPercent: status.resource?.cpuPercent ?? null, databaseMiB: status.resource?.databaseMiB ?? null, walMiB: status.resource?.walMiB ?? null,
      p95: status.receiptToEventMs?.p95 ?? null, p50: status.receiptToEventMs?.p50 ?? null, storagePressure: status.storagePressure,
      retentionDropped: status.retentionDropped, reconnects: status.reconnects, rights: status.rights });
  } catch (error) { samples.push({ at: new Date().toISOString(), error: error.message }); }
  await new Promise(resolve => setTimeout(resolve, 15_000));
}

let freeMiB = null;
try {
  const { statfsSync } = await import('node:fs');
  const db = process.env.GENESIS_DB ? resolve(process.env.GENESIS_DB, '..') : join(homedir(), '.local', 'share', 'genesis');
  const fs = statfsSync(db);
  freeMiB = Math.round(fs.bsize * fs.bavail / 1048576);
} catch { freeMiB = null; }

const ok = samples.filter(s => !s.error);
const regular = ok.filter(s => s.session === 'REGULAR');
const numbers = key => regular.map(s => s[key]).filter(v => typeof v === 'number');
const max = key => (numbers(key).length ? Math.max(...numbers(key)) : null);
const mean = key => (numbers(key).length ? numbers(key).reduce((a, b) => a + b, 0) / numbers(key).length : null);
const first = regular[0], last = regular.at(-1);
const elapsedMin = first && last ? (Date.parse(last.at) - Date.parse(first.at)) / 60_000 : 0;
const measured = {
  samples: samples.length, failedSamples: samples.length - ok.length, regularSessionSamples: regular.length,
  symbols: last?.symbols ?? ok.at(-1)?.symbols ?? null,
  maxRssMiB: max('rssMiB'), maxHeapMiB: max('heapMiB'), meanCpuPercent: mean('cpuPercent'), peakCpuPercent: max('cpuPercent'),
  databaseMiB: last?.databaseMiB ?? null, walMiB: last?.walMiB ?? null,
  databaseGrowthMiBPerHour: first && last && elapsedMin > 0 && first.databaseMiB !== null ? (last.databaseMiB - first.databaseMiB) / (elapsedMin / 60) : null,
  tradesPerMinute: first && last && elapsedMin > 0 ? (last.trades - first.trades) / elapsedMin : null,
  subscribedFraction: regular.length ? regular.filter(s => s.phase === 'SUBSCRIBED').length / regular.length : null,
  maxReceiptMinusEventP95Ms: max('p95'), reconnects: last ? last.reconnects - first.reconnects : null,
  retentionDropped: last?.retentionDropped ?? null, storagePressure: regular.some(s => s.storagePressure), freeStorageMiB: freeMiB,
  rights: last?.rights ?? null,
};
const failures = [];
if (!regular.length) failures.push('NO_REGULAR_SESSION_SAMPLES');
else {
  if (measured.maxRssMiB > E.maxRssMiB) failures.push('RSS');
  if (measured.meanCpuPercent > E.maxMeanCpuPercent) failures.push('MEAN_CPU');
  if (measured.peakCpuPercent > E.maxPeakCpuPercent) failures.push('PEAK_CPU');
  if (freeMiB !== null && freeMiB < E.minFreeStorageMiB) failures.push('FREE_STORAGE');
  if (measured.subscribedFraction < E.minSubscribedFraction) failures.push('STREAM_NOT_SUBSCRIBED');
  if (measured.maxReceiptMinusEventP95Ms !== null && measured.maxReceiptMinusEventP95Ms > E.maxReceiptMinusEventP95Ms) failures.push('FRESHNESS_P95');
  if (measured.retentionDropped > E.maxRetentionDropped || measured.storagePressure) failures.push('RETENTION');
  if (measured.failedSamples) failures.push('STATUS_UNREACHABLE');
}
const current = measured.symbols ?? 5;
const nextStep = E.steps.find(step => step > current) ?? null;
const verdict = !regular.length ? 'INCONCLUSIVE_MARKET_CLOSED' : failures.length ? 'HOLD' : nextStep ? 'EXPAND_OK' : 'AT_PLAN_LIMIT';
const report = { schema: 'GenesisAlpacaResourceProbe/1', envelope: E, minutes, port, startedAt: samples[0]?.at ?? null, endedAt: samples.at(-1)?.at ?? null,
  measured, failures, verdict, recommendation: verdict === 'EXPAND_OK' ? `Measured inside the envelope at ${current} symbols: you may raise GENESIS_ALPACA_SYMBOLS to ${nextStep} symbols, restart, and probe again.`
    : verdict === 'HOLD' ? `Keep ${current} symbols: ${failures.join(', ')} outside the envelope.`
      : verdict === 'AT_PLAN_LIMIT' ? 'Already at the 30-symbol Basic plan limit.' : 'Run again during the US regular session (14:30-21:00 UTC in winter) to measure load.',
  note: 'Measured on this host only; not a provider guarantee, a scientific soak or a 72-hour acceptance run.' };
mkdirSync(out, { recursive: true, mode: 0o700 });
const file = join(out, `alpaca-probe-${current}sym-${new Date().toISOString().replaceAll(':', '-')}.json`);
writeFileSync(file, JSON.stringify({ ...report, samples }, null, 2), { mode: 0o600 });
console.log(JSON.stringify({ ...report, file }, null, 2));
process.exit(verdict === 'HOLD' ? 1 : 0);
