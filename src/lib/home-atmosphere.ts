// Small composited shifts, scheduled only when scrolling or the page changes size.
// No video decoder, continuous JS animation loop or third-party animation library.
const atmosphere=document.querySelector<HTMLElement>('[data-home-atmosphere]');
const toggle=document.querySelector<HTMLButtonElement>('[data-home-motion-toggle]');
if(atmosphere&&toggle){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const compact=matchMedia('(max-width: 600px)');
  let paused=false,frame=0;
  try{paused=sessionStorage.getItem('rr_home_ambient_motion')==='off';}catch{}
  const allowed=()=>!reduced.matches&&!compact.matches;
  const paint=()=>{
    frame=0;
    if(!allowed()||paused||document.hidden)return;
    const range=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    const progress=Math.max(0,Math.min(1,scrollY/range));
    atmosphere.style.setProperty('--ambient-x',(progress*80).toFixed(1)+'px');
    atmosphere.style.setProperty('--ambient-y',(-progress*100).toFixed(1)+'px');
  };
  const schedule=()=>{if(!frame&&allowed()&&!paused&&!document.hidden)frame=requestAnimationFrame(paint);};
  const sync=()=>{
    const running=allowed()&&!paused&&!document.hidden;
    atmosphere.dataset.motion=running?'running':'still';
    toggle.hidden=!allowed();
    toggle.setAttribute('aria-pressed',String(!paused));
    toggle.textContent=paused?'Resume background motion':'Pause background motion';
    if(!allowed()){
      atmosphere.style.removeProperty('--ambient-x');
      atmosphere.style.removeProperty('--ambient-y');
    }
    if(!running&&frame){cancelAnimationFrame(frame);frame=0;}
    if(running)schedule();
  };
  toggle.addEventListener('click',()=>{
    paused=!paused;
    try{sessionStorage.setItem('rr_home_ambient_motion',paused?'off':'on');}catch{}
    sync();
  });
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule,{passive:true});
  addEventListener('pageshow',sync);
  addEventListener('pagehide',()=>{if(frame)cancelAnimationFrame(frame);frame=0;atmosphere.dataset.motion='still';});
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  compact.addEventListener('change',sync);
  sync();
}
