import { handleServerApi } from '../../../src/lib/server-api.mjs';
import { stateId } from '../../../src/lib/server-timer.mjs';
export async function onRequest(context) {
  const cache = caches.default;
  const url = new URL(context.request.url);
  // Only fixed validated routes/queries reach upstream. No caller-controlled destination.
  const action = context.params.action;
  if (!['list','overview','lookup','history'].includes(action)) return new Response('Not found', { status: 404 });
  const byId = action === 'lookup' || action === 'history';
  const id = byId && stateId(url.searchParams.get('id'), url.searchParams.get('region'));
  if (byId && !id) return handleServerApi(context.request);
  const key = new Request(url.origin + '/api/servers/' + action + '?v=3' + (id ? '&id=' + encodeURIComponent(id) : ''));
  if (context.request.method === 'GET') {
    const hit = await cache.match(key).catch(() => null);
    if (hit) return hit;
  }
  const response = await handleServerApi(context.request, { env: context.env });
  if (response.status === 200) context.waitUntil(cache.put(key, response.clone()));
  return response;
}
