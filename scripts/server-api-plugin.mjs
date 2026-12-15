import { localServerEnv } from './directory-preview.mjs';
import { handleServerApi } from '../src/lib/server-api.mjs';
export default function serverApiPlugin() {
  const install = server => { server.middlewares.use(async (req, res, next) => {
    if (!req.url?.startsWith('/api/servers/')) return next();
    try {
      const response = await handleServerApi(new Request(new URL(req.url, 'http://localhost'), { method: req.method }), {env: localServerEnv});
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end('{"error":"Source unavailable. Use the manual calculator."}'); }
  }); };
  return { name: 'robrun-server-api', configureServer: install, configurePreviewServer: install };
}
