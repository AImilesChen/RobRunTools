import {createRemoteJWKSet, jwtVerify} from 'jose';
import {feedbackCategories} from '../../src/lib/feedback-categories.mjs';
import {analyticsView} from '../../cloudflare/feedback/analytics.mjs';

const keySets = new Map();
const headers = {
  'Cache-Control':'private, no-store',
  'Content-Type':'text/html; charset=utf-8',
  'X-Robots-Tag':'noindex, nofollow',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const page = (body, status = 200, title = '反馈收件箱') => new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · ROB RUN Companion</title><style>
*{box-sizing:border-box}body{background:#10161b;color:#f4f5f6;font:16px/1.6 system-ui;margin:0}main{max-width:920px;margin:auto;padding:32px 18px}h1{font-size:clamp(26px,5vw,40px);margin:4px 0 20px}article{background:#1b242a;border:1px solid #41535b;padding:18px 22px;margin:14px 0;overflow-wrap:anywhere}article p{white-space:pre-wrap}small{color:#bfccd2}nav{display:flex;gap:14px;flex-wrap:wrap}a{color:#51ead5}a[aria-current]{color:white;font-weight:700}button{background:#35ddc2;color:#102325;border:0;padding:9px 14px;font-weight:700;cursor:pointer}form{margin-top:12px}
.scroll{overflow:auto}table{border-collapse:collapse;width:100%}td,th{text-align:left;border-bottom:1px solid #41535b;padding:8px}h2{line-height:1.2}h3{margin:24px 0 8px}
</style><main><small>ROB RUN COMPANION</small><h1>${title}</h1>${body}</main></html>`,{status,headers});

async function isAdmin(request, env) {
  const issuer = env.FEEDBACK_ACCESS_ISSUER;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer || '') || !env.FEEDBACK_ACCESS_AUD || !env.FEEDBACK_ADMIN_EMAIL) return false;
  if (!keySets.has(issuer)) keySets.set(issuer, createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer)));
  try {
    const {payload} = await jwtVerify(token,keySets.get(issuer),{
      algorithms:['RS256'],issuer,audience:env.FEEDBACK_ACCESS_AUD,requiredClaims:['exp','email','sub']
    });
    return typeof payload.email === 'string' && payload.email.toLowerCase() === env.FEEDBACK_ADMIN_EMAIL.trim().toLowerCase();
  } catch { return false; }
}

export async function onRequest({request, env}) {
  if (!await isAdmin(request, env)) return page('<p>请通过管理员邮箱验证后访问。</p>',403);
  const url = new URL(request.url);
  if (request.method === 'GET' && url.searchParams.get('view') === 'analytics') {
    return page(await analyticsView(env, url.searchParams.get('days') === '28' ? 28 : 7),200,'网站数据');
  }
  const db = env.FEEDBACK_DB;
  if (!db) return page('<p>收件箱暂时无法连接，请稍后刷新。</p>',503);
  try {
    if (request.method === 'POST') {
      if (request.headers.get('Origin') !== url.origin) return page('<p>请从收件箱操作。</p>',403);
      const form = await request.formData();
      const id = Number(form.get('id')), status = form.get('status');
      if (!Number.isSafeInteger(id) || id < 1 || !['new','done'].includes(status)) return page('<p>无效的操作。</p>',400);
      await db.prepare('UPDATE feedback SET status=? WHERE id=?').bind(status,id).run();
      return new Response(null,{status:303,headers:{...headers,Location:'/admin/'+url.search}});
    }
    if (request.method !== 'GET') return page('<p>不支持此操作。</p>',405);
    const status = url.searchParams.get('status') === 'done' ? 'done' : 'new';
    const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
    const [counts, rows] = await db.batch([
      db.prepare('SELECT status,count(*) AS n FROM feedback GROUP BY status'),
      db.prepare('SELECT id,category,message,email,path,created_at FROM feedback WHERE status=? AND id<? ORDER BY id DESC LIMIT 26').bind(status,before)
    ]);
    const totals = Object.fromEntries(counts.results.map(r => [r.status,r.n]));
    const tabs = ['new','done'].map(s => `<a ${status===s?'aria-current="page"':''} href="?status=${s}">${s==='new'?'待处理':'已处理'}（${totals[s]||0}）</a>`).join('');
    const articles = rows.results.slice(0,25).map(row => `<article><strong>${escape(feedbackCategories[row.category] || row.category)}</strong> · <small>#${row.id} · ${escape(row.created_at)} UTC</small><p>${escape(row.message)}</p><small>来自页面　${escape(row.path)}${row.email?'<br>回复邮箱　'+escape(row.email):''}</small><form method="post"><input type="hidden" name="id" value="${row.id}"><button name="status" value="${status==='new'?'done':'new'}">${status==='new'?'标为已处理':'移回待处理'}</button></form></article>`).join('');
    const next = rows.results.length > 25 ? `<a href="?status=${status}&amp;before=${rows.results[24].id}">下一页 →</a>` : '';
    return page(`<nav>${tabs}<a href="?view=analytics">网站数据</a><a href="/cdn-cgi/access/logout">退出登录</a></nav>${articles || '<p>这个列表暂无反馈。</p>'}${next}`);
  } catch { return page('<p>操作暂时未完成，请刷新后重试。</p>',503); }
}
