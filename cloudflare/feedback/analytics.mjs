import {importPKCS8, SignJWT} from 'jose';

const formatter = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:1});
const number = value => formatter.format(Number(value));
const duration = (seconds, users) => {
  if (!Number(users)) return '—';
  const s = Math.round(Number(seconds) / Number(users));
  return Math.floor(s / 60) + ' 分 ' + s % 60 + ' 秒';
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table = (labels,rows) => rows.length
  ? '<div class="scroll"><table><thead><tr>' + labels.map(x=>'<th>'+escape(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+escape(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
  : '<p>来源尚未返回这个时段的数据。</p>';

async function post(url, body, token) {
  const response = await fetch(url,{method:'POST', headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function accessToken(env) {
  const url = 'https://oauth2.googleapis.com/token';
  const key = await importPKCS8(env.GOOGLE_REPORT_PRIVATE_KEY.replace(/\\n/g,'\n'),'RS256');
  const assertion = await new SignJWT({scope:'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly'})
    .setProtectedHeader({alg:'RS256'}).setIssuedAt().setExpirationTime('10m').setIssuer(env.GOOGLE_REPORT_CLIENT_EMAIL).setAudience(url).sign(key);
  const response = await fetch(url,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw new Error('authorization');
  const result = await response.json();
  if (!result.access_token) throw new Error('authorization');
  return result.access_token;
}

async function trafficReports(env, days, token) {
  const metrics = ['totalUsers','sessions','userEngagementDuration','activeUsers'].map(name=>({name}));
  const base = {dateRanges:[{startDate:days+'daysAgo',endDate:'yesterday'}],metrics,
    dimensionFilter:{filter:{fieldName:'hostName',stringFilter:{matchType:'EXACT',value:'robrun.win'}}}};
  const requests = [
    {...base,dimensions:[{name:'date'}],orderBys:[{dimension:{dimensionName:'date'},desc:true}]},
    {...base,dimensions:[{name:'country'}],orderBys:[{metric:{metricName:'totalUsers'},desc:true}],limit:'10'},
    {...base,dimensions:[{name:'sessionDefaultChannelGroup'}],orderBys:[{metric:{metricName:'sessions'},desc:true}],limit:'10'},
    base,
    {...base,dateRanges:[{startDate:days*2+'daysAgo',endDate:(days+1)+'daysAgo'}]}
  ];
  const data = await post('https://analyticsdata.googleapis.com/v1beta/properties/'+env.GA4_PROPERTY_ID+':batchRunReports',{requests},token);
  return data.reports;
}

async function traffic(env, days, token) {
  const [daily,countries,channels,current,previous] = await trafficReports(env,days,token);
  const rows = (report, format) => (report.rows || []).map(row=>format(row.dimensionValues[0].value,...row.metricValues.map(x=>x.value)));
  const summary = [current,previous].flatMap((report,i)=>(report.rows || []).map(row=>{
    const [users,sessions,seconds,active] = row.metricValues.map(m=>m.value);
    return [(i?'上一周期':'本周期')+' · '+days+' 天',number(users),number(sessions),duration(seconds,active)];
  }));
  const currentMetrics = current.rows?.[0]?.metricValues.map(m=>m.value);
  const highlights = currentMetrics ? '<div class="tiles"><div class="tile"><span>本周期去重访客</span><strong>'+number(currentMetrics[0])+'</strong></div><div class="tile"><span>每活跃用户平均参与时间</span><strong>'+duration(currentMetrics[2],currentMetrics[3])+'</strong></div></div>' : '';
  return highlights+table(['周期','去重访客','会话','每活跃用户平均参与时间'],summary)+'<h3>每日流量</h3><p>按 GA4 媒体资源时区，截止昨天。平均参与时间是页面处于前台的累计参与秒数除以活跃用户数。仅覆盖本站允许统计且访客同意的页面。</p>'+
    table(['日期','访客','会话','每活跃用户平均参与时间'],rows(daily,(date,users,sessions,seconds,active)=>[date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6),number(users),number(sessions),duration(seconds,active)]))+
    '<h3>访客来自哪些国家或地区</h3>'+table(['国家或地区','访客','会话'],rows(countries,(country,users,sessions)=>[country,number(users),number(sessions)]))+
    '<h3>流量来自哪些渠道</h3>'+table(['渠道','会话'],rows(channels,(channel,users,sessions)=>[channel,number(sessions)]));
}

export function reportConfiguration(env) {
  const credentials = Boolean(env.GOOGLE_REPORT_CLIENT_EMAIL && env.GOOGLE_REPORT_PRIVATE_KEY);
  return {credentials, property:/^\d+$/.test(env.GA4_PROPERTY_ID || '')};
}

export async function overviewTraffic(env) {
  const {credentials,property} = reportConfiguration(env);
  const empty = {visitors:'—', engagement:'—', daily:[], countries:[]};
  if (!credentials || !property) return {...empty,status:'待接入'};
  try {
    const reports = await trafficReports(env,7,await accessToken(env));
    const metrics = reports[3].rows?.[0]?.metricValues;
    const breakdown = (report) => (report.rows || []).map(row=>({
      label:row.dimensionValues[0].value, users:Number(row.metricValues[0].value)
    }));
    return {
      visitors:metrics?number(metrics[0].value):'—',
      engagement:metrics?duration(metrics[2].value,metrics[3].value):'—',
      daily:breakdown(reports[0]).reverse(),
      countries:breakdown(reports[1]).slice(0,5),
      status:'已连接'
    };
  } catch { return {...empty,status:'读取失败'}; }
}

async function search(env, days, token) {
  const pacificDate = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const day = (back) => new Date(Date.parse(pacificDate+'T12:00:00Z')-back*86400000).toISOString().slice(0,10);
  const interval = {startDate:day(days+2),endDate:day(3),type:'web',dataState:'final'};
  const url = 'https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(env.GSC_SITE_URL || 'sc-domain:robrun.win')+'/searchAnalytics/query';
  const get = dimensions => post(url,{...interval,dimensions,rowLimit:dimensions[0]==='date'?days:15},token);
  const [daily,queries,pages] = await Promise.all([get(['date']),get(['query']),get(['page'])]);
  const asRows = (result) => (result.rows || []).map(r=>[r.keys[0].replace(/^https:\/\/robrun\.win\//,'/'),number(r.clicks),number(r.impressions),number(r.ctr*100)+'%',number(r.position)]);
  const columns = ['点击','曝光','点击率','平均排名'];
  return '<p>'+interval.startDate+' 至 '+interval.endDate+' · 太平洋时间。仅显示 Google 网页搜索已定稿数据，近期数据有延迟。部分低频搜索词会被隐藏。</p>'+
    table(['日期',...columns],asRows(daily).sort((a,b)=>b[0].localeCompare(a[0])))+
    '<h3>用户搜了什么</h3>'+table(['查询词',...columns],asRows(queries))+
    '<h3>哪些页面获得搜索点击</h3>'+table(['页面',...columns],asRows(pages));
}

export async function analyticsView(env, days) {
  let token;
  if (env.GOOGLE_REPORT_PRIVATE_KEY && env.GOOGLE_REPORT_CLIENT_EMAIL) {
    try { token = await accessToken(env); } catch { /* Show source status in the dashboard. */ }
  }
  const authMessage = env.GOOGLE_REPORT_PRIVATE_KEY && env.GOOGLE_REPORT_CLIENT_EMAIL ? 'Google 身份验证暂时失败，请检查服务账号授权后刷新。' : '尚待连接 Google 只读服务账号。';
  const section = async (title, description, enabled, load, setup) => {
    let content, status;
    if (!enabled || !token) {
      status = enabled && env.GOOGLE_REPORT_PRIVATE_KEY && env.GOOGLE_REPORT_CLIENT_EMAIL ? '授权异常' : '待接入';
      content = '<p>'+(!enabled?setup:authMessage)+'</p>';
    } else {
      try { content=await load(env,days,token); status='已连接'; }
      catch { status='读取失败'; content='<p>请检查 API 与该资源的只读权限，然后刷新报表。</p>'; }
    }
    return `<section class="panel source"><div class="panel-head"><h2>${title}</h2><span class="pill ${status==='已连接'?'ready':'pending'}">${status}</span></div><p class="note">${description}</p>${content}</section>`;
  };
  const sections = await Promise.all([
    section('访问与参与 · GA4','每日访客、平均参与时间、来源国家与流量渠道。',/^\d+$/.test(env.GA4_PROPERTY_ID || ''),traffic,'待设置 GA4 数字媒体资源 ID，并授权读取访问数据。'),
    section('自然搜索 · Search Console','Google 网页搜索的点击、曝光、查询词和落地页。',true,search,'')
  ]);
  const periods = [7,28].map(n=>`<a href="?view=analytics&amp;days=${n}" ${days===n?'aria-current="page"':''}>近 ${n} 天</a>`).join('');
  return `<div class="toolbar"><strong>报表周期</strong><nav class="seg" aria-label="报表周期">${periods}</nav></div>`+sections.join('');
}
