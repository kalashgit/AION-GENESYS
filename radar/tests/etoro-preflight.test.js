import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEtoroClient, entitlementMatrix, inspectCredentialFile } from '../etoro-client.js';

const dir = mkdtempSync(join(tmpdir(), 'etoro-preflight-'));
const write = (name, body, mode = 0o600) => { const p = join(dir, name); writeFileSync(p, body); chmodSync(p, mode); return p; };
test.after(() => rmSync(dir, { recursive: true, force: true }));

test('the credential file is checked as the runtime does and no secret is ever returned', async () => {
  const good = write('good.json', JSON.stringify({ userKey: 'u-secret', apiKey: 'a-secret' }));
  const result = await inspectCredentialFile(good);
  assert.deepEqual(result, { ok: true, form: 'KEY_PAIR', streamCapable: true });
  assert.doesNotMatch(JSON.stringify(result), /secret/);
  assert.equal((await inspectCredentialFile(write('open.json', JSON.stringify({ userKey: 'u', apiKey: 'a' }), 0o644))).code, 'CREDENTIAL_FILE_ACCESS');
  assert.equal((await inspectCredentialFile(write('both.json', JSON.stringify({ userKey: 'u', apiKey: 'a', accessToken: 't' })))).code, 'CREDENTIAL_FILE_FORMAT');
  assert.equal((await inspectCredentialFile(join(dir, 'missing.json'))).code, 'CREDENTIAL_FILE_UNAVAILABLE');
  assert.equal((await inspectCredentialFile(write('bearer.json', JSON.stringify({ accessToken: 't' })))).streamCapable, false);
});

test('the entitlement matrix maps scopes to gates and flags any non-read scope', () => {
  const read = entitlementMatrix(['etoro-public:market-data:read'], 'KEY_PAIR');
  assert.equal(read.readOnly, true);
  assert.equal(read.capabilities.find(c => c.operation.startsWith('rates')).status, 'ENTITLED');
  assert.equal(read.capabilities.find(c => c.operation === 'balances').status, 'NOT_ENTITLED');
  assert.equal(entitlementMatrix(['etoro-public:market-data:read'], 'BEARER_TOKEN').capabilities[0].status, 'NEEDS_KEY_PAIR');
  const unsafe = entitlementMatrix(['etoro-public:trade.real:write'], 'KEY_PAIR');
  assert.equal(unsafe.readOnly, false);
  assert.equal(unsafe.nonReadScopes, 1);
});

test('online preflight validates identity once, hashes the account id and refuses write scopes', async () => {
  const path = write('pair.json', JSON.stringify({ userKey: 'u-secret', apiKey: 'a-secret' }));
  const response = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const calls = [];
  const client = createEtoroClient(path, { fetchImpl: async url => { calls.push(String(url)); return response({ realCid: 4242, scopes: ['etoro-public:market-data:read', 'etoro-public:real:read'] }); } });
  const report = await client.preflight();
  assert.equal(report.readOnly, true);
  assert.equal(report.account.length, 12);
  assert.doesNotMatch(JSON.stringify(report), /4242|secret/);
  assert.deepEqual(calls, ['https://public-api.etoro.com/api/v1/me']);
  const writer = createEtoroClient(path, { fetchImpl: async () => response({ realCid: 1, scopes: ['etoro-public:trade.real:write'] }) });
  await assert.rejects(writer.preflight(), /READ_ONLY_SCOPE_REQUIRED/);
});
