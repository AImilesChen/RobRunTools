export const embeddedDashboard=()=>{try{return new URLSearchParams(location.search).get('embed')==='dashboard'&&window.parent!==window&&window.parent.location.origin===location.origin;}catch{return false;}};
export function workspaceStorage(){
 if(!embeddedDashboard())return {getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),removeItem:key=>localStorage.removeItem(key)};
 const bridge=window.parent.__rrDashboardWorkspace;
 if(bridge)return bridge;
 const fail=()=>{throw Error('Dashboard connection is unavailable. Close this panel and open it again.');};
 return {getItem:fail,setItem:fail,removeItem:fail};
}
export function mountDashboardWorkspace(){
 if(!embeddedDashboard()||document.documentElement.dataset.dashboardEmbed)return;
 document.documentElement.dataset.dashboardEmbed='true';
 document.addEventListener('click',event=>{
  const a=event.target.closest?.('a[href]');if(!a||a.target==='_blank'||event.defaultPrevented)return;
  const url=new URL(a.href,location.href);if(url.origin!==location.origin){a.target='_blank';a.rel='noopener';return;}
  if(/^\/tools\/(loot-calculator|sale-calculator|weapon-compare|inventory)\/$/.test(url.pathname)||/^\/(items|locations|map)\//.test(url.pathname)||['/favorites/','/daily/','/servers/','/weapons/'].includes(url.pathname)){url.searchParams.set('embed','dashboard');a.href=url.href;}
  else if(!a.getAttribute('href')?.startsWith('#')){a.target='_blank';a.rel='noopener';}
 });
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]')){event.preventDefault();window.parent.postMessage({type:'rr-dashboard-close-editor'},location.origin);}});
}
