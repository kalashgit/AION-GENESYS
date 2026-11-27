// T03: redacted investigation traces to the founder's own Langfuse Cloud project (zero cost: the Hobby tier), over Langfuse's public
// ingestion API with Basic auth. Nothing here is a model call; Langfuse only stores and shows the trace.
//
// What leaves the host, and when:
// - Test trace (genesis.sh langfuse-test): only the Genesis version and the time. No market-derived content, so it needs no rights
//   decision and proves a real receipt.
// - Structural trace of each recorded investigation (genesis-memory): the evidence lineage graph as identifiers, kinds, source and
//   instrument names, times, producer versions and revision numbers. No prices, sizes, text, directions, states, URLs, account or
//   broker data, and no credentials. It leaves only while the 'export' purpose is attested for the market source of that
//   instrument (provider-rights.js); an unattested, revoked or unknown source sends nothing and the item is counted, not queued.
// - Derived content (stance, conclusions, evidence text) is NOT exported: Alpaca's published terms forbid sharing data or derivatives
//   with third parties and only Alpaca can waive that; Coinbase's permission has not been confirmed to cover it.
// Fixed hosts only (the two Langfuse Cloud regions). Keys come from an owner-only 0600 file outside the checkout.
//
// Structure follows Langfuse's best-practices page (last updated 17 Nov 2026, as supplied by the founder):
// - One trace is one self-contained unit of work: one recorded investigation of one instrument. A session groups the investigations
//   of one instrument on one UTC day (its evolving thread); the instrument is also in metadata.
// - Names are an API (evaluators, dashboards and saved views match them): stable, verb-first, low-cardinality, never a run-specific
//   value and never a model name. They are pinned in SPAN_NAMES and by a test. Run-specific values live in metadata.
// - Trace input/output say what a reviewer needs at a glance, without market-derived content: the instrument and why it was recorded,
//   and how many lineage records the trace holds.
// - Environment and release are set; tags are a small fixed set known at creation. No user id: one founder, nothing to attribute.
// - No generations: Genesis makes no model calls, so there is no model, token or cost to record and none is faked. A local model
//   step added later gets one generation per invocation with its model name and usage.
// - Pending items are flushed when the runtime stops (the flush-before-exit rule for short-lived work).
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { appendEvidence } from './evidence.js';
import { transaction } from './store.js';
import { investigationTrace } from './investigation-trace.js';
import { providerRights } from './provider-rights.js';

export const LANGFUSE = Object.freeze({
  version: 'genesis-langfuse-export/1', hosts: Object.freeze(['https://cloud.langfuse.com', 'https://us.cloud.langfuse.com']),
  path: '/api/public/ingestion', maxQueue: 50, chunk: 50, flushMs: 5000, drainMs: 4000, timeoutMs: 8000, authPauseMs: 900_000, retryMs: 30_000, maxAttempts: 3,
  source: 'genesis-langfuse', receiptKind: 'LANGFUSE_RECEIPT',
});
const L = LANGFUSE;
const SOURCE_OF = { COINBASE_TRADE_LAST: 'coinbase-exchange-private', ALPACA_IEX_TRADE_LAST: 'alpaca-iex' };
const iso = ms => new Date(ms).toISOString();
const digest = text => createHash('sha256').update(text).digest('hex');
const META = ['source', 'instrument', 'producer', 'revision'];
// Evidence kind -> action-first observation name. Treat as an API: renaming silently breaks evaluators, dashboards and saved views.
export const SPAN_NAMES = Object.freeze({
  GENESIS_SYNTHESIS: 'record-investigation', BAR_REVISION: 'build-bar', MARKET_OBSERVATION: 'receive-trade', EQUITY_RECEIPT_BATCH: 'receive-trade-batch',
  MARKET_RECEIPT_BATCH: 'receive-trade-batch', INTELLIGENCE_CLAIM: 'publish-official-claim', INVESTIGATION: 'investigate-event',
  MARKET_RESPONSE: 'measure-market-response', COVERAGE_GAP: 'record-coverage-gap', HOST_CLOCK_OBSERVATION: 'measure-host-clock',
});
const kebab = kind => String(kind ?? 'evidence').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'evidence';
export const spanName = kind => SPAN_NAMES[kind] ?? `record-${kebab(kind)}`;
const kindOf = name => String(name ?? '').replace(/^genesis:/, '');

export function resolveHost(value) {
  const host = value === undefined || value === '' ? L.hosts[0] : value.replace(/\/+$/, '');
  if (!L.hosts.includes(host)) throw new Error('GENESIS_LANGFUSE_HOST_NOT_ALLOWED');
  return host;
}

export async function readLangfuseKeys(file) {
  const info = await stat(file);
  if (!info.isFile() || (info.mode & 0o077) !== 0 || info.size > 4096 || info.uid !== process.getuid()) throw new Error('LANGFUSE_KEY_FILE_NOT_PRIVATE');
  const { publicKey, secretKey } = JSON.parse(await readFile(file, 'utf8'));
  if (!/^pk-lf-[A-Za-z0-9-]{8,80}$/.test(publicKey ?? '') || !/^sk-lf-[A-Za-z0-9-]{8,80}$/.test(secretKey ?? '')) throw new Error('LANGFUSE_KEYS_INVALID');
  return { publicKey, secretKey };
}

// Whitelist rebuild of a trace batch: only the fields named above survive; ingestion event ids are deterministic, so a resend is idempotent.
export function structuralBatch(batch, nowMs, context = {}) {
  const { environment = 'production', release = null, instrument = null, truncated = false } = context;
  const clean = value => (typeof value === 'string' ? value.slice(0, 120) : typeof value === 'number' && Number.isFinite(value) ? value : null);
  const meta = source => Object.fromEntries(META.filter(key => source?.[key] !== undefined && source[key] !== null).map(key => [key, clean(source[key])]));
  return (batch ?? []).map(event => {
    const body = event.body ?? {};
    const kind = kindOf(body.name);
    const lineageRecords = (batch ?? []).filter(item => item.type !== 'trace-create').length;
    const out = event.type === 'trace-create'
      ? { id: body.id, name: spanName(kind), timestamp: body.timestamp, environment, ...(release ? { release } : {}),
        ...(instrument ? { sessionId: `${instrument}:${iso(nowMs).slice(0, 10)}` } : {}),
        input: { instrument: instrument ?? body.metadata?.instrument ?? null, trigger: 'stance or conditions changed' },
        output: { lineageRecords, truncated: Boolean(truncated) },
        metadata: { ...meta(body.metadata), evidenceKind: kind, exporter: L.version }, tags: ['genesis', 'investigation', 'structural'] }
      : { id: body.id, traceId: body.traceId, parentObservationId: body.parentObservationId ?? null, name: spanName(body.name),
        startTime: body.startTime, endTime: body.endTime, environment, metadata: { ...meta(body.metadata), evidenceKind: String(body.name ?? '').slice(0, 60) } };
    return { id: digest(`${event.type}|${out.id}`).slice(0, 36), type: event.type, timestamp: iso(nowMs), body: out };
  });
}

export function testBatch(nowMs, { environment = 'production', release = null } = {}) {
  const id = digest(`receipt-test|${nowMs}`);
  return [{ id: digest(`trace-create|${id}`).slice(0, 36), type: 'trace-create', timestamp: iso(nowMs),
    body: { id, name: 'send-receipt-test', timestamp: iso(nowMs), environment, ...(release ? { release } : {}), input: { check: 'langfuse export receipt' },
      output: { exporter: L.version }, metadata: { version: L.version }, tags: ['genesis', 'receipt-test'] } }];
}

export function createLangfuseExporter({ db, keyFile, host, fetchImpl = fetch, clock = Date.now, environment = 'production', release = null } = {}) {
  const base = resolveHost(host);
  if (!/^[a-z0-9_-]{1,40}$/.test(environment) || environment.startsWith('langfuse')) throw new Error('GENESIS_LANGFUSE_ENVIRONMENT_INVALID');
  const releaseTag = typeof release === 'string' && /^[0-9a-f]{7,40}$/.test(release) ? release : null;
  const queue = [];
  const stats = { state: 'READY', sent: 0, failed: 0, blockedByRights: 0, dropped: 0, lastReceipt: null, lastError: null, pausedUntil: 0 };
  let keys = null;

  async function post(batch) {
    keys ??= await readLangfuseKeys(keyFile);
    const response = await fetchImpl(`${base}${L.path}`, { method: 'POST', signal: AbortSignal.timeout(L.timeoutMs),
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${keys.publicKey}:${keys.secretKey}`).toString('base64')}` },
      body: JSON.stringify({ batch, metadata: { source: 'genesis-terminal', version: L.version } }) });
    let result = null;
    try { result = await response.json(); } catch { /* an error page, not JSON */ }
    return { http: response.status, accepted: result?.successes?.length ?? 0, rejected: result?.errors?.length ?? 0 };
  }

  function receipt(outcome, events, tier, nowMs) {
    stats.lastReceipt = { at: iso(nowMs), http: outcome.http ?? null, accepted: outcome.accepted ?? 0, rejected: outcome.rejected ?? 0, events, tier, host: base };
    if (!db) return;
    try {
      transaction(db, () => appendEvidence(db, { kind: L.receiptKind, source: L.source, key: [iso(nowMs), tier, events], receivedAt: iso(nowMs), processedAt: iso(nowMs),
        producerVersion: L.version, rightsProfile: 'founder-local-control/1', body: { ...stats.lastReceipt, note: 'Counts only: what was sent is not retained here.' } }));
    } catch { /* storage pressure: the receipt is still reported */ }
  }

  async function send(batch, tier) {
    const nowMs = clock();
    let accepted = 0, rejected = 0, http = null;
    for (let i = 0; i < batch.length; i += L.chunk) {
      const outcome = await post(batch.slice(i, i + L.chunk));
      http = outcome.http; accepted += outcome.accepted; rejected += outcome.rejected;
      if (outcome.http === 401 || outcome.http === 403) { stats.state = 'AUTH_ERROR'; stats.pausedUntil = nowMs + L.authPauseMs; break; }
      if (outcome.http >= 300 && outcome.http !== 207) break;
    }
    receipt({ http, accepted, rejected }, batch.length, tier, nowMs);
    const ok = http !== null && (http === 207 || http < 300) && rejected === 0;
    if (ok) { stats.sent += accepted; stats.state = 'READY'; stats.lastError = null; } else { stats.failed += batch.length - accepted; stats.lastError = `HTTP_${http}`; }
    return { ok, http, accepted, rejected };
  }

  return {
    // The Terminal calls this after genesis-memory records a changed investigation.
    enqueue({ evidenceId, inv }) {
      const source = SOURCE_OF[inv?.basis];
      if (!source || typeof evidenceId !== 'string') return false;
      if (!providerRights(source, 'export', inv.instrument).allowed) { stats.blockedByRights += 1; return false; }
      if (queue.length >= L.maxQueue) { queue.shift(); stats.dropped += 1; }
      queue.push({ evidenceId, source, instrument: inv.instrument, attempts: 0 });
      return true;
    },
    async sendTest() {
      try { return await send(testBatch(clock(), { environment, release: releaseTag }), 'RECEIPT_TEST'); }
      catch (error) { stats.lastError = error.message; stats.state = 'ERROR'; return { ok: false, error: error.message }; }
    },
    async flush() {
      if (!queue.length || clock() < stats.pausedUntil) return 0;
      const item = queue[0];
      // Rights are re-checked at send time: a revoked or unattested source never leaves, even if it was queued earlier.
      if (!providerRights(item.source, 'export', item.instrument).allowed) { queue.shift(); stats.blockedByRights += 1; return 0; }
      try {
        const full = investigationTrace(db, item.evidenceId, iso(clock()));
        const trace = full.langfuse.batch;
        const result = trace.length ? await send(structuralBatch(trace, clock(), { environment, release: releaseTag, instrument: item.instrument, truncated: full.truncated }), 'STRUCTURAL') : { ok: true };
        if (result.ok) queue.shift();
        else if (++item.attempts >= L.maxAttempts) { queue.shift(); stats.dropped += 1; }
      } catch (error) {
        stats.lastError = error.message;
        if (++item.attempts >= L.maxAttempts) { queue.shift(); stats.dropped += 1; }
      }
      return 1;
    },
    async run(signal) {
      while (!signal.aborted) {
        try { await this.flush(); } catch { /* counted in stats */ }
        await new Promise(resolve => { const t = setTimeout(resolve, L.flushMs); signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true }); });
      }
      await this.drain();
    },
    // Flush-before-exit: send what is queued, within a short budget, then stop (anything left is counted, not lost silently).
    async drain(budgetMs = L.drainMs) {
      const until = clock() + budgetMs;
      while (queue.length && clock() < until) { if (!(await this.flush())) break; }
      if (queue.length) { stats.dropped += queue.length; queue.length = 0; }
    },
    status: () => ({ model: L.version, host: base, ...stats, queued: queue.length, tier: 'STRUCTURAL', content: 'NOT_EXPORTED' }),
  };
}
