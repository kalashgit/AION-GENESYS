// Issue #105 founder preflight for the Alpaca IEX market-data credential and the TV host. Never prints a key or secret.
// Usage: node scripts/alpaca-preflight.mjs [--online] [--seconds=30]
//   Offline (default): credential file as the runtime reads it (regular file, owner-only 0600, this user, format),
//   Node/architecture, time-zone data, NYSE session now, storage (database, WAL, free space, cap), memory, private
//   LAN addresses for phone pairing, and the founder rights state for retain/derive.
//   --online: one REST request (IEX daily bars for SPY) and, only when Genesis is not running (the Basic plan allows one
//   stream connection), one bounded WebSocket session that authenticates, subscribes and counts trades.
/* global process, console */
import { existsSync, statSync, statfsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { networkInterfaces, totalmem, freemem, homedir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { ALPACA, createAlpacaRest, openAlpacaStream, readAlpacaCredentials } from '../radar/alpaca-client.js';
import { parseSymbols } from '../radar/alpaca-worker.js';
import { sessionAt, timeZoneVerified, SESSION_CALENDAR } from '../radar/equity-session.js';
import { providerRights } from '../radar/provider-rights.js';
import { loadAttestations } from '../radar/rights-attestation.js';
import { loadRevocations } from '../radar/rights-revocation.js';

const args = process.argv.slice(2);
const online = args.includes('--online');
const seconds = Math.min(120, Math.max(5, Number(args.find(a => a.startsWith('--seconds='))?.split('=')[1] ?? 30) || 30));
const port = Number(process.env.GENESIS_PORT ?? 8814);
const credentialFile = resolve(process.env.GENESIS_ALPACA_CREDENTIAL_FILE ?? ALPACA.defaultCredentialFile);
const database = resolve(process.env.GENESIS_DB ?? `${homedir()}/.local/share/genesis/genesis-live.sqlite`);
const capMiB = Number(process.env.GENESIS_EVIDENCE_MAX_MIB ?? 2048);
const mib = bytes => Math.round(bytes / 104857.6) / 10;
const report = { schema: 'GenesisAlpacaPreflight/1', at: new Date().toISOString(), checks: {}, next: [] };
const fail = (name, detail) => { report.checks[name] = { ok: false, ...detail }; };
const pass = (name, detail = {}) => { report.checks[name] = { ok: true, ...detail }; };

// Host
pass('host', { node: process.version, arch: process.arch, platform: process.platform, nodeOk: Number(process.versions.node.split('.')[0]) >= 24 });
if (!report.checks.host.nodeOk) report.next.push('Node 24 or later is required (package.json engines).');
pass('memory', { totalMiB: mib(totalmem()), freeMiB: mib(freemem()) });

// Symbols
try { pass('symbols', { symbols: parseSymbols(process.env.GENESIS_ALPACA_SYMBOLS), limit: ALPACA.maxSymbols }); }
catch { fail('symbols', { code: 'GENESIS_ALPACA_SYMBOLS_INVALID', limit: ALPACA.maxSymbols }); }
const symbols = report.checks.symbols.symbols ?? ['SPY'];

// Credential file (never printed)
const credentials = await readAlpacaCredentials(credentialFile);
if (credentials.ok) pass('credentialFile', { path: credentialFile, mode: '0600', owner: 'this user', format: '{apiKey, secretKey}' });
else {
  fail('credentialFile', { path: credentialFile, code: credentials.code });
  report.next.push(credentials.code === 'CREDENTIAL_FILE_ACCESS' ? `chmod 600 ${credentialFile} (owner-only, owned by this Termux user)`
    : credentials.code === 'CREDENTIAL_FILE_FORMAT' ? 'The file must be JSON {"apiKey": "...", "secretKey": "..."} with no other content.'
      : `Credential file not readable at ${credentialFile}.`);
}

// Time zone and session (fails closed to UNKNOWN without IANA data)
const session = sessionAt(Date.now());
if (timeZoneVerified) pass('timeZone', { calendar: SESSION_CALENDAR.version, sessionNow: session.state, reason: session.reason ?? null, tradingDate: session.tradingDate ?? null });
else { fail('timeZone', { code: 'TIME_ZONE_DATA_UNAVAILABLE' }); report.next.push('This Node build lacks America/New_York time-zone data: equities would stay UNKNOWN (no ranking, no episodes).'); }

// Storage: same guard as the runtime (128 MiB free) plus the evidence cap.
try {
  const fs = statfsSync(existsSync(database) ? dirname(database) : dirname(dirname(database)));
  const freeMiB = mib(fs.bsize * fs.bavail);
  const size = path => { try { return statSync(path).size; } catch { return 0; } };
  const dbMiB = mib(size(database)), walMiB = mib(size(`${database}-wal`));
  const detail = { database, exists: existsSync(database), databaseMiB: dbMiB, walMiB, freeMiB, capMiB, guardFreeMiB: 128, capFits: freeMiB >= capMiB - dbMiB + 128 };
  if (freeMiB >= 128 && dbMiB < capMiB) pass('storage', detail); else fail('storage', detail);
  if (!detail.capFits) report.next.push(`Free space (${freeMiB} MiB) cannot hold the ${capMiB} MiB evidence cap plus the 128 MiB guard; lower GENESIS_EVIDENCE_MAX_MIB.`);
} catch { fail('storage', { database, code: 'STATFS_UNAVAILABLE' }); }

// Rights: replay the founder register exactly as the runtime does.
if (existsSync(database)) {
  try {
    const db = new DatabaseSync(database, { readOnly: true });
    try { loadRevocations(db); loadAttestations(db); } finally { db.close(); }
  } catch { /* an unreadable or uninitialised database leaves the defaults (UNKNOWN fails closed) */ }
}
const purposes = Object.fromEntries(['observe', 'retain', 'derive', 'private_display'].map(p => [p, providerRights('alpaca-iex', p, 'SPY.IEX').allowed]));
pass('rights', { provider: 'alpaca-iex', purposes, attested: purposes.retain && purposes.derive });
if (!purposes.retain || !purposes.derive) report.next.push('Retain and derive stay closed until the founder attests (genesis.sh attest, or Sources → Rights on the TV).');

// Phone pairing addresses
const lan = Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i => i.address);
pass('lan', { privateAddresses: lan, pairing: lan.length ? `GENESIS_LAN_HOST=${lan[0]} then open http://${lan[0]}:${port} on the iPhone (same Wi-Fi) and enter the TV's six-digit code` : 'no private IPv4 address found' });

// Is Genesis already running? (one stream connection per Basic account)
let running = null;
try {
  const health = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(2000) });
  running = health.ok ? await health.json() : null;
} catch { running = null; }
report.genesisRunning = Boolean(running);
if (running?.equity_phase) report.genesisEquity = { phase: running.equity_phase, session: running.equity_session, rights: running.equity_rights };

if (online && credentials.ok) {
  const rest = createAlpacaRest({ credentials });
  const end = new Date().toISOString(), start = new Date(Date.now() - 10 * 86_400_000).toISOString();
  const bars = await rest.bars({ symbols: ['SPY'], timeframe: '1Day', start, end, limit: 20 });
  if (bars.error) fail('restEntitlement', { code: bars.error });
  else pass('restEntitlement', { host: 'data.alpaca.markets', feed: 'iex', spyDailyBars: bars.json?.bars?.SPY?.length ?? 0 });
  if (running) report.checks.streamProbe = { ok: null, skipped: 'GENESIS_RUNNING', note: 'The Basic plan allows one stream connection; Genesis holds it. See /api/alpaca/status.' };
  else {
    const result = await new Promise(done => {
      const states = [];
      let trades = 0, latencies = [];
      const stream = openAlpacaStream({ credentials, symbols,
        onMessage: (message, receivedMs) => { if (message.T === 't') { trades += 1; const t = Date.parse(message.t); if (Number.isFinite(t)) latencies.push(receivedMs - t); } },
        onState: state => { states.push(state.phase); if (['FAILED', 'DISCONNECTED', 'STALLED'].includes(state.phase)) finish(state); } });
      const timer = setTimeout(() => { stream.close(); finish({ phase: 'COMPLETED' }); }, seconds * 1000);
      let finished = false;
      function finish(state) {
        if (finished) return;
        finished = true; clearTimeout(timer);
        latencies = latencies.sort((a, b) => a - b);
        const pct = p => (latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(p * latencies.length))] : null);
        done({ phases: states, outcome: state.phase, code: state.code ?? null, seconds, trades, receiptMinusEventMs: { p50: pct(0.5), p95: pct(0.95), samples: latencies.length } });
      }
    });
    const ok = result.phases.includes('SUBSCRIBED');
    report.checks.streamProbe = { ok, ...result, session: sessionAt(Date.now()).state,
      note: result.trades === 0 && session.state !== 'REGULAR' ? 'Zero trades outside the regular session is expected on IEX.' : undefined };
  }
}

const mandatory = ['host', 'symbols', 'credentialFile', 'timeZone', 'storage'];
report.ok = mandatory.every(name => report.checks[name]?.ok) && report.checks.host.nodeOk && (!online || report.checks.restEntitlement?.ok !== false);
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
