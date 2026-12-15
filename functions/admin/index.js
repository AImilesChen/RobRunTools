import {overviewView, settingsView} from '../../cloudflare/feedback/overview.mjs';
import {adminDocument} from '../../cloudflare/feedback/admin-layout.mjs';
import {createRemoteJWKSet, jwtVerify} from 'jose';
import {analyticsView} from '../../cloudflare/feedback/analytics.mjs';
import {serverMonitorView} from '../../cloudflare/feedback/server-monitor.mjs';

const keySets = new Map();
const feedbackCategories = {correction:'数据纠错',bug:'功能问题',suggestion:'改进建议',other:'其他反馈'};
const headers = {
  'Cache-Control':'private, no-store',
  'Content-Type':'text/html; charset=utf-8',
  'X-Robots-Tag':'noindex, nofollow',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const page = (body, status = 200, title = '反馈收件箱', active) =>
  new Response(adminDocument(title,body,active),{status,headers});

function record(row, status, preview = false) {
  const label = status === 'new' ? '待处理' : '已处理';
  const action = status === 'new' ? 'done' : 'new';
  const form = preview ? '' : `<form method="post"><input type="hidden" name="id" value="${row.id}"><button name="status" value="${action}">${action==='done'?'标为已处理':'移回待处理'}</button></form>`;
  return `<article class="record"><div class="row-head"><strong>${escape(feedbackCategories[row.category] || row.category)}</strong><small>#${row.id} · ${escape(row.created_at)} UTC</small></div><p class="message">${escape(row.message)}</p><div class="meta">来自页面　${escape(row.path)}${row.email && !preview?'<br>回复邮箱　'+escape(row.email):''}</div>${preview?`<span class="pill">${label}</span>`:form}</article>`;
}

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
  if (request.method === 'GET' && url.searchParams.get('view') === 'servers') {
    return page(await serverMonitorView(env),200,'服务器监控','servers');
  }
  if (request.method === 'GET' && url.searchParams.get('view') === 'analytics') {
    return page(await analyticsView(env, url.searchParams.get('days') === '28' ? 28 : 7),200,'网站数据','analytics');
  }
  if (request.method === 'GET' && url.searchParams.get('view') === 'settings') {
    return page(await settingsView(env),200,'接入状态','settings');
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
    const overview = !url.searchParams.has('status') && !url.searchParams.has('before') && url.searchParams.get('view') !== 'inbox';
    const listing = overview
      ? db.prepare('SELECT id,category,message,path,created_at,status FROM feedback ORDER BY id DESC LIMIT 3')
      : db.prepare('SELECT id,category,message,email,path,created_at FROM feedback WHERE status=? AND id<? ORDER BY id DESC LIMIT 26').bind(status,before);
    const [counts, rows] = await db.batch([
      db.prepare('SELECT status,count(*) AS n FROM feedback GROUP BY status'), listing
    ]);
    const totals = Object.fromEntries(counts.results.map(r => [r.status,r.n]));
    const states = [['new','待处理'],['done','已处理']];
    if (overview) {
      const latest = rows.results.map(row=>record(row,row.status,true)).join('');
      return page(await overviewView(env,totals,latest),200,'运营总览','overview');
    }
    const tabs = states.map(([id,label]) => `<a ${status===id?'aria-current="page"':''} href="?status=${id}">${label}（${totals[id]||0}）</a>`).join('');
    const articles = rows.results.slice(0,25).map(row => record(row,status)).join('');
    const next = rows.results.length > 25 ? `<a href="?status=${status}&amp;before=${rows.results[24].id}">下一页 →</a>` : '';
    const emptyTitle = before !== Number.MAX_SAFE_INTEGER ? '已到列表末尾' : status === 'new' ? '暂无待处理反馈' : '暂无已处理反馈';
    const empty = `<div class="empty"><strong>${emptyTitle}</strong><p>${status==='new'?'用户通过网站右下角的 Feedback 提交后，反馈会出现在待处理列表。':'在待处理列表中标为已处理的反馈会显示在这里。'}</p><a href="?status=${status==='new'?'done':'new'}">查看${status==='new'?'已处理':'待处理'}反馈 →</a></div>`;
    return page(`<section class="panel"><div class="filters"><h2>反馈列表</h2><nav class="seg" aria-label="处理状态">${tabs}</nav></div>${articles||empty}${next}</section>`,200,'反馈收件箱','inbox');
  } catch { return page('<p>操作暂时未完成，请刷新后重试。</p>',503); }
}
