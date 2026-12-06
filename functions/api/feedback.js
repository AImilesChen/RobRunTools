import { feedbackCategories } from '../../src/lib/feedback-categories.mjs';

const reply = (status, message) => Response.json({message}, {
  status, headers: {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'}
});

export async function onRequest({request, env}) {
  if (request.method !== 'POST') return reply(405, 'Use the feedback form to send a message.');
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403, 'Open the form on this site.');
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415, 'Use the feedback form.');
  const reader = request.body?.getReader();
  if (!reader) return reply(400, 'Your message is missing.');
  let data;
  try {
    const decoder = new TextDecoder();
    let size = 0, raw = '';
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16000) { await reader.cancel(); return reply(413, 'Your message is too long.'); }
      raw += decoder.decode(value, {stream:true});
    }
    data = JSON.parse(raw + decoder.decode());
  } catch { return reply(400, 'Please check the form and try again.'); }
  const {id, category, path, trap} = data ?? {};
  const message = typeof data?.message === 'string' ? data.message.trim() : '';
  const email = typeof data?.email === 'string' ? data.email.trim() : '';
  if (trap || typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
    || !Object.hasOwn(feedbackCategories, category) || !message || message.length > 2000
    || typeof path !== 'string' || !/^\/(?!\/)[^?#\\\s]{0,500}$/.test(path)
    || (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) {
    return reply(400, 'Check your message and email address, then try again.');
  }
  try {
    const db = env.FEEDBACK_DB;
    if (!db || !env.FEEDBACK_RATE_SECRET) return reply(503, 'Feedback is temporarily unavailable. Your message is still here.');
    const window = Math.floor(Date.now()/900000);
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(env.FEEDBACK_RATE_SECRET), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(window + ':' + (request.headers.get('CF-Connecting-IP') || 'local')));
    const bucket = Array.from(new Uint8Array(signature), n => n.toString(16).padStart(2,'0')).join('');
    // A D1 batch is atomic. A retry with the same request id uses no additional allowance.
    const result = await db.batch([
      db.prepare('DELETE FROM feedback_limits WHERE window < ?').bind(window),
      db.prepare('INSERT OR IGNORE INTO feedback_limits VALUES (?, ?, 0)').bind(bucket, window),
      db.prepare('INSERT OR IGNORE INTO feedback(request_id,category,message,path,email) SELECT ?,?,?,?,? WHERE (SELECT count FROM feedback_limits WHERE bucket=?) < 6').bind(id,category,message,path,email,bucket),
      db.prepare('UPDATE feedback_limits SET count=count+1 WHERE bucket=? AND changes()=1').bind(bucket),
      db.prepare('SELECT 1 AS accepted FROM feedback WHERE request_id=?').bind(id)
    ]);
    if (!result[4].results.length) return reply(429, 'Please wait 15 minutes before sending more feedback.');
    return reply(200, 'Thank you. Your feedback has been saved.');
  } catch { return reply(503, 'Feedback is temporarily unavailable. Your message is still here.'); }
}
