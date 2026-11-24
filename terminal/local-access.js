// Single-user local development policy. Forwarded headers are never authority.
export const RESEARCH_PATHS = new Set(['/api/genesys/health', '/api/genesys/review']);
export function isLoopback(address) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
}
export function localRequestAllowed(req, port, extraOrigins = []) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`];
  const origins = new Set([...hosts.map(host => `http://${host}`), ...extraOrigins]);
  return isLoopback(req.socket.remoteAddress) && hosts.includes(req.headers.host) &&
    !Object.keys(req.headers).some(key => key === 'forwarded' || key.startsWith('x-forwarded-') || key === 'x-real-ip') &&
    req.headers['sec-fetch-site'] !== 'cross-site' &&
    (!req.headers.origin || origins.has(req.headers.origin));
}
export function deny(res, status, error) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ error }));
}
export function localOnlyPlugin(extraPaths = []) {
  const allowedPaths = new Set([...RESEARCH_PATHS, ...extraPaths]);
  function configure(server) {
    server.middlewares.use((req, res, next) => {
      const port = server.httpServer?.address()?.port;
      if (!localRequestAllowed(req, port)) return deny(res, 403, 'Local development access only');
      const path = req.url.split('?')[0];
      if (path.startsWith('/api') && !allowedPaths.has(req.url)) return deny(res, 404, 'API disabled');
      next();
    });
  }
  return { name: 'oracle-local-only', configureServer: configure, configurePreviewServer: configure };
}
