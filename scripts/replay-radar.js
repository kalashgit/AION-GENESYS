// Sweep 9: start a REPLAY of the live evidence store. A separate process from the live runtime (which may keep running):
// loopback only, its own port (GENESIS_REPLAY_PORT, default 8788), the database opened read-only, no workers, no
// network sources, no notifications, no broker. Stop it with Ctrl-C (or genesis.sh replay stop).
//   GENESIS_DB              live database to replay (default data/genesis-live.sqlite)
//   GENESIS_REPLAY_FROM     optional ISO start time (default: 6 hours before the last stored bar, or the first bar)
import { accessSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../radar/server.js';
import { loadConfig } from '../radar/config.js';
import { replaySpan } from '../radar/bars-at.js';
import { createReplayClock, openReplayDatabase } from '../radar/replay.js';
import { createTechnicalAnalysis } from '../radar/technical-analysis.js';

const staticRoot = fileURLToPath(new URL('../terminal/dist/genesis', import.meta.url));
accessSync(fileURLToPath(new URL('../terminal/dist/genesis/replay.html', import.meta.url)));
const { port, threshold, resolve: resolvePct } = loadConfig({ RADAR_PORT: process.env.GENESIS_REPLAY_PORT ?? '8788' });
let db;
try {
  db = openReplayDatabase(resolve(process.env.GENESIS_DB ?? 'data/genesis-live.sqlite'));
  const span = replaySpan(db);
  if (!span.first || !span.last) throw new Error('GENESIS_REPLAY_NO_STORED_BARS');
  const firstMs = Date.parse(span.first), lastMs = Date.parse(span.last);
  const from = process.env.GENESIS_REPLAY_FROM ? Date.parse(process.env.GENESIS_REPLAY_FROM) : Math.max(firstMs, lastMs - 6 * 3_600_000);
  if (!Number.isFinite(from)) throw new Error('GENESIS_REPLAY_FROM_INVALID');
  const config = {
    port, threshold, resolve: resolvePct, staticRoot, mode: 'REPLAY', fixtureMode: false,
    replayClock: createReplayClock({ firstMs, lastMs, startMs: from, speed: 60 }),
    technicalEngine: 'GENESIS_JS', technicalAnalysis: createTechnicalAnalysis(null),
    notifier: Object.freeze({ replay: true }), // never sends: no route in REPLAY reaches it
  };
  const server = createApp(db, config);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => db.close()));
  server.once('error', () => { console.error('Genesis REPLAY could not bind its local HTTP port'); db.close(); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`Genesis Terminal (REPLAY, read-only): http://127.0.0.1:${port}  stored bars ${span.first} to ${span.last}`));
} catch (error) {
  db?.close();
  const known = /^GENESIS_REPLAY_/.test(error.message) ? error.message : 'Genesis REPLAY could not open the evidence store';
  console.error(known);
  process.exitCode = 1;
}
