# PR #1 local-development access policy

The standard workflow is a single-user local workspace. Bind Vite dev to `127.0.0.1:5173`, preview to `127.0.0.1:4173`, and Genesys to `127.0.0.1:8788`. Do not use this mode to share a television/phone session over the LAN.

The reviewed starting configuration bound Vite to all interfaces and proxied `/api` to an inherited optional broker relay. A loopback proxy target did not authorize the client reaching it. The standard broker proxy is now removed; only the exact research health/review paths are proxied. All other `/api` paths, prefixes, suffixes and query variants are rejected before Vite's SPA fallback. `server.js` is an inert disabled entrypoint: it reads no environment, creates no listener and makes no broker connection. `npm run api` fails with an explicit disabled message and does not load `.env`.

## Access enforcement

The Vite development/preview middleware and research HTTP service independently check the actual socket peer, exact Host including listening port, Origin when supplied, and cross-site fetch metadata. A forwarded identity is never trusted. `Forwarded`, every `X-Forwarded-*` header and `X-Real-IP` are rejected. Host values naming another machine, `Origin: null` and foreign origins are rejected. A local CLI may omit Origin, but it must still be connected through a loopback socket with the correct Host. Browser review requests must use JSON, keeping form-based cross-site requests outside the accepted contract.

These checks apply even if somebody manually overrides Vite's bind address. A real non-loopback HTTP connection, with forged localhost Host and Origin, must receive 403 without incrementing a mocked backend's invocation count. The worker repeats that test independently. Default-loopback binding and application checks are both required. This policy does not authenticate other local OS processes; it is not a multi-user, shared-host or public service authorization system.

Vite dotenv loading is disabled (`envDir:false`) and no custom environment prefix is exposed to browser code (`envPrefix:[]`). The application uses no such variables. The worker retains the 64 KiB input/output bounds, two concurrent-process limit, fixed executable/script, five-second timeout, limited environment and no credential forwarding. It has no broker endpoints. No token, account key, broker scope or model runtime is needed by this work unit.

## Tests and evidence

`terminal/tests/network-boundary.test.js` verifies actual dev and preview servers, direct worker requests, forged Host/Origin/forwarded identities, rejected broker/unknown routes, real non-loopback peers and the disabled broker entrypoint. `genesys-server.test.js` verifies method/body/size restrictions and explicit worker failure. Chromium verifies that the chart/controls still work when the review endpoint returns 503. Browser fixtures contain no credentials and intercept exchange traffic. See `verification.md` for measured results and exact-commit CI evidence.

## Future authenticated LAN mode — design only

Do not expose the present proxy or enable trust in forwarded headers. A future separate gateway needs authenticated, short-lived pairing; TLS; signed scoped session tokens; origin/CSRF policy; per-session capabilities; expiry/revocation on every request; rate limits; audit receipts; and a narrowly allowlisted proxy-to-worker boundary. Broker services must remain isolated from the research route and process. Require tests with two actual devices, unauthenticated clients, expired/revoked tokens and replayed commands. No LAN gateway, pairing, broker authorization or deployment is implemented or approved here.
