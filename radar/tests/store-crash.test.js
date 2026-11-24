import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { snapshot } from '../api.js';
import { openGenesisDatabase } from '../fixture.js';

const fixtureModule = new URL('../fixture.js', import.meta.url).href;
const intakeModule = new URL('../official-intelligence.js', import.meta.url).href;
const writerScript = `
  import { openGenesisDatabase } from ${JSON.stringify(fixtureModule)};
  import { fedSource, ingestOfficialItems } from ${JSON.stringify(intakeModule)};
  const db = openGenesisDatabase(process.argv[1], false);
  db.exec('BEGIN IMMEDIATE');
  ingestOfficialItems(db, fedSource, [{
    key: 'crash-check',
    url: 'https://www.federalreserve.gov/newsevents/pressreleases/crash-check.htm',
    title: 'Board releases a custody test statement',
    publishedAt: '2026-11-24T10:00:00.000Z',
    tags: ['macro'],
  }], '2026-11-24T10:01:00.000Z');
  process.on('message', message => {
    if (message !== 'commit') throw new Error('Unexpected test instruction');
    db.exec('COMMIT');
    process.send('committed');
  });
  process.send('prepared');
`;

function counts(db) {
  const { evidence, outbox } = db.prepare(`SELECT
    (SELECT count(*) FROM evidence WHERE kind='INTELLIGENCE_CLAIM') AS evidence,
    (SELECT count(*) FROM current_events WHERE pending_outbox=1) AS outbox`).get();
  return [evidence, outbox];
}

test('crash recovery preserves committed evidence and outbox while a concurrent writer is fenced', { timeout: 10_000 }, async () => {
  const directory = mkdtempSync(join(tmpdir(), 'genesis-wal-crash-'));
  const file = join(directory, 'evidence.sqlite');
  const contender = openGenesisDatabase(file, false);
  const reader = new DatabaseSync(file, { readOnly: true });
  const startWriter = () => spawn(process.execPath, ['--input-type=module', '--eval', writerScript, file],
    { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  const receive = async child => (await once(child, 'message', { signal: AbortSignal.timeout(4000) }))[0];
  const children = [];
  const stop = async child => {
    if (child.signalCode || child.exitCode !== null) return;
    const exit = once(child, 'exit', { signal: AbortSignal.timeout(2000) });
    child.kill('SIGKILL');
    assert.deepEqual(await exit, [null, 'SIGKILL']);
  };
  try {
    assert.equal(contender.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
    assert.equal(contender.prepare('PRAGMA synchronous').get().synchronous, 2);
    contender.exec('PRAGMA busy_timeout = 50');
    const interrupted = startWriter();
    children.push(interrupted);
    assert.equal(await receive(interrupted), 'prepared');
    assert.deepEqual(counts(reader), [0, 0]);
    assert.equal(snapshot(contender, { mode: 'LIVE_INTELLIGENCE' }).events.length, 0);
    assert.throws(() => contender.exec('BEGIN IMMEDIATE'), /database is locked/);
    await stop(interrupted);
    assert.deepEqual(counts(reader), [0, 0]);

    const retry = startWriter();
    children.push(retry);
    assert.equal(await receive(retry), 'prepared');
    const committed = receive(retry);
    retry.send('commit');
    assert.equal(await committed, 'committed');
    await stop(retry);
    assert.deepEqual(counts(reader), [1, 1]);
    const recovered = openGenesisDatabase(file, false);
    try {
      assert.deepEqual(counts(recovered), [1, 1]);
      assert.equal(recovered.prepare('PRAGMA quick_check').get().quick_check, 'ok');
    } finally { recovered.close(); }
  } finally {
    try { await Promise.all(children.map(stop)); }
    finally {
      reader.close();
      contender.close();
      rmSync(directory, { recursive: true, force: true });
    }
  }
});
