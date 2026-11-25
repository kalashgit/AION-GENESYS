// B01 founder preflight for the eToro read-only credential. Never prints a key, token or account id.
// Usage: GENESIS_ETORO_CREDENTIAL_FILE=/private/etoro.json node --use-env-proxy scripts/etoro-preflight.mjs [--online]
// Offline (default) checks the file as the runtime would: regular file, owner-only (0600), owned by this user,
// at most 8 KiB, exactly one documented form. --online also reads /api/v1/me once to verify read-only scopes.
/* global process, console */
import { createEtoroClient, entitlementMatrix, inspectCredentialFile } from '../radar/etoro-client.js';

const path = process.env.GENESIS_ETORO_CREDENTIAL_FILE;
if (!path) { console.log(JSON.stringify({ ok: false, code: 'GENESIS_ETORO_CREDENTIAL_FILE_NOT_SET' })); process.exit(2); }
const file = await inspectCredentialFile(path);
if (!file.ok || !process.argv.includes('--online')) {
  console.log(JSON.stringify({ ...file, online: false, next: file.ok ? 'Run again with --online to verify read-only scopes' : 'chmod 600 the file, own it as the service user, and use {"userKey","apiKey"}' }));
  process.exit(file.ok ? 0 : 1);
}
try {
  const report = await createEtoroClient(path).preflight();
  console.log(JSON.stringify({ ...report, online: true }));
  process.exit(report.readOnly ? 0 : 3);
} catch (error) {
  console.log(JSON.stringify({ ok: false, code: error.code ?? 'PROVIDER_UNAVAILABLE', online: true, matrixWithoutScopes: entitlementMatrix([], file.form).capabilities.length }));
  process.exit(1);
}
