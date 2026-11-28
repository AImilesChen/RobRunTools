import definitions from '../data/map-3d.json';

// This bridge stays small. WebGL and Three.js are imported only after a 3D action.
export function mount3DControls(root: HTMLElement, callbacks: {
  payload: () => any; select: (kind: string, id: string) => void;
  addNote: (position: {u:number;v:number}) => void; changed: (mode: string) => void;
  mode2D: () => void;
}) {
  const config = definitions[root.dataset.mapId as keyof typeof definitions];
  if (!config) return null;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const host = $('[data-map-3d]'), status = $('[data-3d-status]'), tools = $('[data-3d-tools]');
  const error = $('[data-3d-error]'), cut = $<HTMLInputElement>('[data-3d-cut]'), cutValue = $('[data-3d-cut-value]');
  let viewer: any = null, pending: AbortController | null = null, mode = '2d';
  function buttons() {
    root.dataset.viewMode = mode; host.hidden = mode !== '3d';
    root.querySelectorAll<HTMLButtonElement>('[data-map-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mapMode === mode)));
    tools.hidden = mode !== '3d' || !viewer; error.hidden = true;
    root.querySelectorAll<HTMLAnchorElement>('[data-map-choice-link]').forEach(link=>{
      const url=new URL(link.href);url.hash=mode==='3d'&&link.dataset.supports3d==='true'?'view=3d':'';
      link.href=url.pathname+url.hash;
    });
  }
  function fail(message: string) {
    pending?.abort(); pending = null; viewer?.dispose(); viewer = null;
    mode = '2d'; buttons(); status.hidden = true; error.hidden = false;
    $('[data-3d-error-message]').textContent = message;
    root.dataset.ready3d = 'false'; callbacks.mode2D(); callbacks.changed('2d');
  }
  async function show(next: string, notify = true) {
    mode = next === '3d' ? '3d' : '2d'; buttons();
    if (notify) callbacks.changed(mode);
    if (mode === '2d') {
      pending?.abort(); pending = null; status.hidden = true; viewer?.setActive(false); callbacks.mode2D(); return;
    }
    if (viewer) { viewer.setActive(true); sync(); focus(); return; }
    if (pending) return;
    const request = new AbortController(); pending = request;
    status.hidden = false; status.textContent = 'Loading 3D viewer…'; root.dataset.ready3d = 'loading';
    const timeout = setTimeout(() => { if(pending===request)fail('3D took too long to load. Your 2D map and saved places are still available.'); }, 25000);
    try {
      const module = await import('./map-3d-viewer.mjs'); request.signal.throwIfAborted();
      const result = await module.create3DViewer({ host, metadataURL:config.metadata, signal:request.signal,
        onProgress:(text:string)=>{ if(pending===request)status.textContent=text; },
        onSelect:callbacks.select, onMapClick:callbacks.addNote, onFailure:fail });
      if (pending !== request || request.signal.aborted || mode !== '3d') { result.dispose(); return; }
      viewer = result; pending = null; status.hidden = true; tools.hidden = false;
      const terrainControl=root.querySelector<HTMLInputElement>('[data-three-layer="terrain"]');
      if(terrainControl?.parentElement)terrainControl.parentElement.hidden=!result.stats.terrainSamples;
      root.querySelectorAll<HTMLInputElement>('[data-3d-layer]').forEach(input=>viewer.setLayer(input.dataset.threeLayer,input.checked));
      viewer.cut(Number(cut.value)===200?null:Number(cut.value));
      root.dataset.ready3d = 'true'; root.dataset.geometryBytes = String(result.stats.packedBytes);
      sync(); focus();
    } catch(e) {
      if (!request.signal.aborted && (pending===request || viewer)) fail('3D could not load on this device. Continue in 2D or try again.');
    } finally { clearTimeout(timeout); if(pending===request)pending=null; }
  }
  function sync() { viewer?.update(callbacks.payload()); }
  function focus() { const object = callbacks.payload().selection; if(mode==='3d'&&object)viewer?.focus(object); }
  root.querySelectorAll<HTMLButtonElement>('[data-map-mode]').forEach(b=>b.addEventListener('click',()=>void show(b.dataset.mapMode!)));
  $('[data-3d-retry]').addEventListener('click',()=>void show('3d'));
  $('[data-3d-cancel]').addEventListener('click',()=>void show('2d'));
  $('[data-3d-top]').addEventListener('click',()=>viewer?.reset(true));
  root.querySelectorAll<HTMLInputElement>('[data-3d-layer]').forEach(input=>input.addEventListener('change',()=>viewer?.setLayer(input.dataset.threeLayer,input.checked)));
  cut.addEventListener('input',()=>{ const value=Number(cut.value); cutValue.textContent=value===200?'Off':String(value); viewer?.cut(value===200?null:value); });
  $('[data-3d-roof]').addEventListener('click',()=>{const height=viewer?.roofOff();if(height===null||height===undefined){$('[data-3d-feedback]').textContent='Choose a city building to cut below its roof.';return;}cut.value=String(Math.round(height));cutValue.textContent=height.toFixed(1);$('[data-3d-feedback]').textContent='Roof cut applied to the selected building height.';});
  $('[data-3d-reset-cut]').addEventListener('click',()=>{cut.value='200';cutValue.textContent='Off';viewer?.cut(null);$('[data-3d-feedback]').textContent='';});
  window.addEventListener('pagehide',()=>{pending?.abort();viewer?.dispose();viewer=null;pending=null;});
  window.addEventListener('pageshow',event=>{if(event.persisted&&mode==='3d')void show('3d',false);});
  return { sync, focus, show, isActive:()=>mode==='3d', zoom:(factor:number)=>viewer?.zoom(factor), reset:()=>viewer?.reset() };
}
