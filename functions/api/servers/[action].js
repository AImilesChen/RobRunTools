import { handleServerApi } from '../../../src/lib/server-api.mjs';
export async function onRequest(context) {
  const cache = caches.default;
  const url = new URL(context.request.url);
  // Only fixed validated routes/queries reach upstream. No caller-controlled destination.
  const action = context.params.action;
  if (!['list','overview','lookup'].includes(action)) return new Response('Not found', { status: 404 });
  const key = new Request(url.origin + '/api/servers/' + action + (action === 'lookup' ? '?id=' + encodeURIComponent(url.searchParams.get('id') || '') + '&region=' + encodeURIComponent(url.searchParams.get('region') || 'eu') : ''));
  if (context.request.method === 'GET') {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const response = await handleServerApi(context.request);
  if (response.status === 200) context.waitUntil(cache.put(key, response.clone()));
  return response;
}
