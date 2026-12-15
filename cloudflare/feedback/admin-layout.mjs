const sections = [
  ['overview','运营总览','/admin/'],
  ['inbox','反馈收件箱','?view=inbox'],
  ['analytics','网站数据','?view=analytics'],
  ['servers','服务器监控','?view=servers'],
  ['settings','接入状态','?view=settings']
];

export function adminDocument(title, body, active) {
  const navigation = sections.map(([id,label,href]) =>
    `<a href="${href}" ${active===id?'aria-current="page"':''}>${label}</a>`).join('');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · ROB RUN Companion</title><style>
*{box-sizing:border-box}
:root{color-scheme:dark;--bg:#10171c;--panel:#19242b;--edge:#374950;--text:#ecf3f5;--muted:#b3c2c8;--accent:#55e7d4}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif}
header.top,.wrap{width:min(1160px,100%);margin:auto;padding-inline:clamp(16px,3vw,40px)}
.bar{background:#162027;border-bottom:1px solid var(--edge)}
.top{display:flex;align-items:center;justify-content:space-between;min-height:68px;gap:12px}
.brand{border-left:4px solid #cefc49;padding-left:12px;font-weight:850;letter-spacing:.02em}.brand span{color:var(--muted);font-size:.85rem;margin-left:.65em;font-weight:500}
.wrap{padding-top:28px;padding-bottom:60px}
.shell{display:grid;grid-template-columns:170px minmax(0,1fr);gap:clamp(20px,3vw,44px)}
.side{display:flex;flex-direction:column;gap:5px;align-self:start;border-right:1px solid var(--edge);padding-right:14px}
a{color:var(--accent);text-underline-offset:4px}a:hover{text-decoration:underline}
.side a,.seg a,.exit{text-decoration:none;display:inline-flex;align-items:center;min-height:44px;padding:8px 12px;color:var(--muted);font-weight:600}
.side a[aria-current]{background:#1c393c;color:var(--accent);box-shadow:inset 3px 0 var(--accent)}
.exit{font-size:.88rem}.side a:hover,.seg a:hover,.exit:hover{color:white;background:#25343b}
main{min-width:0}h1,h2,h3,p{margin:0}h1{font-size:clamp(26px,3vw,36px);line-height:1.25;margin:0 0 20px}
h2{font-size:1.18rem;line-height:1.45}h3{font-size:1rem;margin:22px 0 8px}
.panel,.tile{background:var(--panel);border:1px solid var(--edge);border-radius:8px}
.panel{padding:clamp(16px,2.1vw,26px);margin-bottom:16px;overflow-wrap:anywhere}
.panel-head,.row-head,.toolbar,.filters{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 16px}
.panel-head{margin-bottom:14px}.panel-head a,.quiet,small,.note{font-size:.9rem}.quiet,small,.note,.meta{color:var(--muted)}
.tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:20px}
.tile{padding:16px 20px;display:grid;color:var(--text);text-decoration:none}.tile strong{font-size:2.25rem;line-height:1.2;font-variant-numeric:tabular-nums}.tile:first-child{border-top:3px solid var(--accent)}
.tile:hover{background:#213139}
.seg{display:inline-flex;flex-wrap:wrap;gap:3px;padding:3px;border:1px solid var(--edge);border-radius:7px;background:#10191f}
.seg a{border-radius:4px;font-size:.9rem}.seg a[aria-current]{color:#0b2323;background:var(--accent)}
.toolbar,.filters{margin-bottom:18px}.empty{padding:20px 0 8px;border-top:1px solid var(--edge)}.empty p,.source p{color:var(--muted);margin:.35em 0}.empty a{display:inline-block;margin-top:8px}
.record{padding:16px 0;border-top:1px solid var(--edge)}.record:last-child{padding-bottom:0}.message{white-space:pre-wrap;overflow-wrap:anywhere;margin:10px 0}.meta{font-size:.9rem}
.pill{display:inline-block;font-size:.8rem;padding:2px 9px;border-radius:12px;font-weight:700;border:1px solid #5b6466;color:#daeaed}.pending{color:#ffcd87;border-color:#756043}.ready{color:var(--accent);border-color:#38756c}
button{font:inherit;font-size:.9rem;font-weight:700;background:#22403f;color:var(--accent);border:1px solid #427670;border-radius:5px;padding:8px 14px;min-height:42px;cursor:pointer}button:hover{background:#31504e}
.record form{margin-top:12px}.scroll{overflow:auto;margin:12px 0}table{border-collapse:collapse;width:100%;font-size:.92rem;font-variant-numeric:tabular-nums}td,th{text-align:start;border-bottom:1px solid var(--edge);padding:9px}th{color:var(--muted);background:#142027;white-space:nowrap}td:not(:first-child){white-space:nowrap}
:focus-visible{outline:3px solid #d3ff55;outline-offset:2px}
@media(max-width:720px){.top{min-height:54px}.brand span{display:none}.wrap{padding-top:12px}.shell{grid-template-columns:minmax(0,1fr);gap:18px}.side{flex-direction:row;border:0;border-bottom:1px solid var(--edge);padding:0 0 6px;gap:2px}.side a{font-size:.92rem;padding-inline:10px}.side a[aria-current]{box-shadow:inset 0 -2px var(--accent)}.tile{padding:13px}.tile strong{font-size:1.9rem}.tiles{gap:8px}.panel{padding:15px}.seg a{padding-inline:9px}}
.summary{grid-template-columns:repeat(4,minmax(0,1fr))}.summary .tile{border-top:3px solid var(--accent);gap:6px;align-content:start}.summary .tile:nth-child(2){border-top-color:#b9a1fa}.summary .tile:nth-child(3){border-top-color:#ffbd6c}.summary .tile:nth-child(4){border-top-color:#99b8ca}.summary strong{font-size:clamp(19px,2vw,30px)}.summary small{font-size:.8rem}
.dashboard-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-bottom:16px}.dashboard-grid .panel{margin:0}
.services{margin:0}.services>div,.ranking li{display:flex;align-items:baseline;justify-content:space-between;gap:12px;border-top:1px solid var(--edge);padding:11px 0}.services dd{margin:0;text-align:right}.ranking{list-style:none;padding:0;margin:0}.bars{list-style:none;padding:0;margin:0}.bars li{display:grid;grid-template-columns:46px minmax(35px,1fr) auto;align-items:center;gap:10px;margin:8px 0}.bars progress{width:100%;accent-color:var(--accent)}.panel .note+a{display:inline-block;margin-top:12px}
@media(max-width:960px){.summary{grid-template-columns:1fr 1fr}}
@media(max-width:720px){.side{flex-wrap:wrap}.dashboard-grid{grid-template-columns:1fr}.side a{padding-inline:8px}}
</style></head><body><div class="bar"><header class="top"><div class="brand">ROB RUN <span>Companion 管理后台</span></div>${active?'<a class="exit" href="/cdn-cgi/access/logout">退出登录</a>':''}</header></div><div class="wrap ${active?'shell':''}">${active?`<nav class="side" aria-label="后台栏目">${navigation}</nav>`:''}<main><h1>${title}</h1>${body}</main></div></body></html>`;
}
