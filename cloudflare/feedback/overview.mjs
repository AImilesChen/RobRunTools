import {overviewTraffic, reportConfiguration} from './analytics.mjs';

const escape = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export async function settingsView(env) {
  const {credentials,property}=reportConfiguration(env);
  let dbStatus='未绑定';
  if (env.FEEDBACK_DB) {
    try {
      await env.FEEDBACK_DB.prepare('SELECT id FROM feedback LIMIT 1').all();
      dbStatus='可读取';
    } catch { dbStatus='读取失败'; }
  }
  const row=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<section class="panel"><div class="panel-head"><h2>后台服务</h2></div><dl class="services">
    ${row('管理员身份','本次请求已验证')}${row('反馈数据库',dbStatus)}</dl></section>
    <section class="panel"><div class="panel-head"><h2>Google 报表配置</h2><a href="?view=analytics">检查报表 →</a></div><dl class="services">
    ${row('只读服务账号凭据',credentials?'已配置':'待配置')}
    ${row('GA4 数字媒体资源 ID',property?'已配置':'待配置')}
    ${row('Search Console 查询资源',escape(env.GSC_SITE_URL || 'sc-domain:robrun.win'))}</dl>
    <p class="note">打开网站数据可检查 Google 是否允许读取该资源。</p></section>`;
}

export async function overviewView(env, totals, recent) {
  const traffic=await overviewTraffic(env);
  const tile=(title,value,note,href,label=title)=>`<a class="tile" href="${href}" aria-label="${label}"><span>${title}</span><strong>${value}</strong><small>${note}</small></a>`;
  const period=traffic.status==='已连接'?'截至昨天 · GA4':traffic.status+' · GA4';
  const tiles=[
    tile('近 7 天去重访客',traffic.visitors,period,'?view=analytics'),
    tile('平均参与时间',traffic.engagement,'每活跃用户 · 近 7 天','?view=analytics'),
    tile('待处理反馈',totals.new||0,'进入处理队列','?status=new',`待处理（${totals.new||0}）`),
    tile('已处理反馈',totals.done||0,'查看历史反馈','?status=done',`已处理（${totals.done||0}）`)
  ].join('');
  const max=Math.max(1,...traffic.daily.map(day=>day.users));
  const bars=traffic.daily.map(({label,users})=>`<li><span>${escape(label.slice(4,6)+'/'+label.slice(6,8))}</span><progress aria-hidden="true" max="${max}" value="${users}"></progress><strong>${users}</strong></li>`).join('');
  const ranks=traffic.countries.map(({label,users})=>`<li><span>${escape(label)}</span><strong>${users}</strong></li>`).join('');
  const unavailable=traffic.status==='待接入'
    ? '<p class="note">GA4 尚待接入。</p><a href="?view=settings">查看接入状态 →</a>'
    : traffic.status==='读取失败' ? '<p class="note">本次读取失败。</p><a href="/admin/">重新读取 →</a>' : '<p class="note">此时段暂无记录。</p>';
  return `<div class="tiles summary">${tiles}</div><div class="dashboard-grid">
    <section class="panel"><div class="panel-head"><h2>每日访客趋势</h2><a href="?view=analytics">查看报表 →</a></div>${bars?'<ol class="bars">'+bars+'</ol>':unavailable}</section>
    <section class="panel"><div class="panel-head"><h2>访客来源国家和地区</h2></div>${ranks?'<ol class="ranking">'+ranks+'</ol>':unavailable}</section></div>
    <section class="panel"><div class="panel-head"><h2>最近反馈</h2><a href="?view=inbox">打开收件箱 →</a></div>${recent||'<div class="empty"><strong>还没有收到反馈</strong><p>用户通过网站右下角的 Feedback 提交后，记录会出现在这里。</p></div>'}</section>`;
}
