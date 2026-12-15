const escape = v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const stamp = v=>v ? new Date(v).toISOString().slice(5,16).replace('T',' ') : '暂无记录';
const labels={'eu/first-timers':'欧洲新手','eu/veterans':'欧洲老手','na/first-timers':'美东新手','na/veterans':'美东老手'};
const kinds={openings:'新服检查',full:'全量同步',lookup:'按编号查询'};
const services=rows=>'<dl class="services">'+rows.map(([k,v])=>'<div><dt>'+escape(k)+'</dt><dd>'+escape(v)+'</dd></div>').join('')+'</dl>';
function records(title,headers,rows,empty) {
  const head=headers.map(v=>'<th scope="col">'+v+'</th>').join('');
  return '<section class="panel"><h2>'+title+'</h2>'+(rows.length?
    '<div class="scroll"><table><thead><tr>'+head+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':
    '<p class="note">'+empty+'</p>')+'</section>';
}
export async function serverMonitorView(env) {
  try {
    const response=await env.SERVER_DIRECTORY.fetch('https://directory.internal/monitor',{signal:AbortSignal.timeout(4500)});
    if (!response.ok) throw Error();
    const data=await response.json();
    const groups=data.groups.map(g=>[labels[g.group],g.total]);
    const total=data.groups.reduce((sum,g)=>sum+g.total,0);
    return '<div class="tiles summary">'+[
      ['当前活跃',data.fullAt?total:'—'],['已结束记录',data.archived],
      ['未匹配编号',data.missCount],['异常记录',data.failureCount]
    ].map(([label,value])=>'<div class="tile">'+label+'<strong>'+escape(value)+'</strong></div>').join('')+'</div>'+
    '<div class="dashboard-grid"><section class="panel"><h2>同步状态</h2>'+
    services([['当前状态',data.delayed?'更新延迟':'正常'],['新服检查 · 10 分钟',stamp(data.quickAt)],
      ['全量核对 · 6 小时',stamp(data.fullAt)],['下次任务',stamp(data.next)]])+
    '</section><section class="panel"><h2>活跃服务器</h2>'+services(groups)+'</section></div>'+
    '<p class="note">时间均为 UTC。已结束记录保留 30 天，查询与异常统计覆盖最近 7 天。重复查询可能命中缓存。</p>'+
    records('未匹配编号 · 最近 30 个',['服务器','核查次数','最后核查'],data.misses.map(m=>
      '<tr><td><a href="/servers/?state='+encodeURIComponent(m.code)+'">'+escape(m.code)+'</a></td><td>'+escape(m.checks)+'</td><td>'+stamp(m.stamp)+'</td></tr>'),'没有未匹配的编号。')+
    records('同步与查询异常 · 最近 16 条',['任务','原因','时间'],data.failures.map(f=>
      '<tr><td>'+escape(kinds[f.kind]||'其他')+'</td><td>'+escape(f.reason)+'</td><td>'+stamp(f.stamp)+'</td></tr>'),'没有记录到异常。');
  } catch {
    return '<section class="panel"><h2>暂时无法读取服务器监控</h2><p>请确认服务器目录服务已连接，稍后刷新重试。</p></section>';
  }
}
