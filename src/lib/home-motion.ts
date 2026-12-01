// Visible mission backgrounds play silently together on desktop; mobile stays opt-in.
type Preview = {root:HTMLElement; video:HTMLVideoElement; button:HTMLButtonElement; ratio:number; userPaused:boolean; failed:boolean; requested:boolean; manual:boolean};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const compact=matchMedia('(max-width: 760px)');
const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
const toggle=document.querySelector<HTMLButtonElement>('[data-home-video-toggle]');
const previews:Preview[]=[];
let userPreference:boolean|null=null;
try {const saved=sessionStorage.getItem('robrun-home-previews');if(saved==='off')userPreference=false;} catch {}
const canAuto=()=>!document.hidden&&!reduced.matches&&!connection?.saveData&&(userPreference??!compact.matches);

function refresh(){
 if(toggle){toggle.hidden=false;toggle.setAttribute('aria-pressed',String(canAuto()));toggle.textContent=canAuto()?'Pause previews':'Play previews';}
 for(const p of previews){
  const playing=p.requested&&!p.video.paused;
  p.button.textContent=playing?'Ⅱ':'▶';
  p.button.setAttribute('aria-pressed',String(playing));
  p.button.setAttribute('aria-label',`${playing?'Pause':'Play'} ${p.root.dataset.previewLabel} gameplay preview`);
  p.button.title=`${playing?'Pause':'Play'} preview`;
 }
}
function stop(p:Preview){
 p.requested=false;p.manual=false;p.video.pause();
 refresh();
}
function start(p:Preview,explicit=false){
 if(document.hidden||p.failed||p.ratio<.01)return;
 if(p.requested){if(explicit)p.manual=true;return;}
 if(explicit&&!canAuto())for(const other of previews)if(other!==p&&other.requested)stop(other);
 p.requested=true;p.manual=explicit;
 if(!p.video.getAttribute('src'))p.video.src=p.video.dataset.homeClip!;
 p.video.muted=true;
 void p.video.play().catch(error=>{
  if(!p.requested)return;
  if(error?.name==='NotAllowedError')userPreference=false;
  stop(p);
 });
}
function choose(){
 const featureVisible=previews.some(p=>p.root.dataset.homePreview==='feature'&&p.ratio>=.45);
 for(const p of previews){
  const suppressed=featureVisible&&p.root.dataset.homePreview==='mission';
  if(p.requested&&(p.ratio<.15||document.hidden||(!p.manual&&(!canAuto()||suppressed))))stop(p);
  if(!p.requested&&canAuto()&&!suppressed&&p.ratio>=.45&&!p.userPaused&&!p.failed)start(p);
 }
}
const observer=new IntersectionObserver(entries=>{
 for(const e of entries){const p=previews.find(p=>p.root===e.target);if(p)p.ratio=e.intersectionRatio;}
 choose();
},{threshold:[0,.01,.15,.45,.7]});
for(const root of document.querySelectorAll<HTMLElement>('[data-home-preview]')){
 const video=root.querySelector<HTMLVideoElement>('[data-home-clip]');
 const button=root.querySelector<HTMLButtonElement>('[data-preview-toggle]');
 if(!video||!button)continue;
 const p:Preview={root,video,button,ratio:0,userPaused:false,failed:false,requested:false,manual:false};
 previews.push(p);button.hidden=false;observer.observe(root);
 video.addEventListener('playing',()=>{if(p.requested){root.dataset.previewReady='true';refresh();}});
 video.addEventListener('pause',refresh);
 video.addEventListener('error',()=>{
  p.failed=true;delete root.dataset.previewReady;
  const feedback=root.querySelector<HTMLElement>('[data-preview-error]');if(feedback)feedback.hidden=false;
  stop(p);choose();
 });
 button.addEventListener('click',()=>{
  if(p.requested){p.userPaused=true;stop(p);return;}
  if(p.failed){p.failed=false;video.removeAttribute('src');video.load();const feedback=root.querySelector<HTMLElement>('[data-preview-error]');if(feedback)feedback.hidden=true;}
  p.userPaused=false;start(p,true);
 });
}
toggle?.addEventListener('click',()=>{
 userPreference=!canAuto();
 try{sessionStorage.setItem('robrun-home-previews',userPreference?'on':'off');}catch{}
 if(!userPreference){for(const p of previews)if(p.requested)stop(p);}else for(const p of previews)p.userPaused=false;
 choose();refresh();
});
for(const query of [reduced,compact])query.addEventListener('change',()=>{choose();refresh();});
document.addEventListener('visibilitychange',choose);
window.addEventListener('pagehide',()=>{for(const p of previews)if(p.requested)stop(p);});
refresh();
