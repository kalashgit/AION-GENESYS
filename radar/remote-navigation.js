import { timingSafeEqual } from 'node:crypto';

const pages = new Set(['overview', 'charts', 'intelligence', 'portfolio', 'sources']);
export function createRemoteNavigation(token, { now = Date.now, ttlMs = 30 * 60_000 } = {}) {
  if (typeof token !== 'string' || !/^[a-f0-9]{48,128}$/i.test(token)) throw new TypeError('Remote token must be 48–128 hex characters');
  const expected = Buffer.from('Bearer ' + token);
  const deadline = now() + ttlMs;
  let state = { revision: 0, page: null };
  function authorized(header) {
    const supplied = Buffer.from(typeof header === 'string' ? header : '');
    return now() < deadline && supplied.length === expected.length && timingSafeEqual(expected, supplied);
  }
  return {
    authorized,
    read: () => ({ ...state }),
    navigate(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 1 || !pages.has(input.action)) return false;
      state = { revision: state.revision + 1, page: input.action };
      return true;
    }
  };
}

export async function handleRemoteNavigation(remote, request, response, path, json) {
  if (!remote) return json(404, { error: 'Remote disabled' });
  if (!remote.authorized(request.headers.authorization)) return json(401, { error: 'Remote session unavailable' });
  if (path === '/api/remote/state' && request.method === 'GET') return json(200, remote.read());
  if (path !== '/api/remote/command' || request.method !== 'POST') return json(405, { error: 'Method not allowed' });
  if (!/^application\/json(?:\s*;.*)?$/i.test(request.headers['content-type'] ?? '')) return json(415, { error: 'JSON required' });
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 256) return json(413, { error: 'Too large' });
  }
  let input;
  try { input = JSON.parse(body); } catch { return json(400, { error: 'Invalid JSON' }); }
  if (!remote.navigate(input)) return json(400, { error: 'Unknown navigation command' });
  response.writeHead(204); response.end();
}
