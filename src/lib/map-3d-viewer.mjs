import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { decodeGeometry, referencePosition, worldToMap, terrainMesh } from './map-3d-geometry.mjs';

export async function create3DViewer({ host, metadataURL, signal, onProgress, onSelect, onMapClick, onFailure }) {
  let renderer, controls, observer;
  const scene = new THREE.Scene(), materials = new Set(), geometries = new Set(), textures = new Map();
  let active = true, disposed = false, frame = 0, objects = [], selected = null;
  const draw = () => {
    frame = 0;
    if (active && !disposed && !document.hidden && host.clientWidth && host.clientHeight) renderer.render(scene, camera);
  };
  const render = () => { if (!disposed && !frame) frame = requestAnimationFrame(draw); };
  const camera = new THREE.PerspectiveCamera(45, 1, 1, 9000);
  const geometry = (positions, indices) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (indices) g.setIndex(new THREE.BufferAttribute(indices, 1)); g.computeVertexNormals(); geometries.add(g); return g;
  };
  const material = color => { const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }); materials.add(m); return m; };
  function dispose() {
    if (disposed) return; disposed = true; active = false; cancelAnimationFrame(frame);
    observer?.disconnect(); controls?.dispose();
    document.removeEventListener('visibilitychange', render);
    for (const g of geometries) g.dispose(); for (const m of materials) m.dispose(); for (const t of textures.values()) t.dispose();
    renderer?.dispose(); renderer?.domElement.remove();
  }
  try {
    signal.throwIfAborted();
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(max-width:767px)').matches ? 1.25 : 1.5));
    renderer.setClearColor(0x252e26); renderer.localClippingEnabled = true;
    renderer.domElement.setAttribute('aria-label', '3D map. Use the location list to choose a place, or drag to rotate.');
    renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); if (!disposed) { dispose(); onFailure('The graphics context was lost. Try 3D again or continue in 2D.'); } });
    host.prepend(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xe7f1d8, 0x4c493b, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2.2); light.position.set(500, 1000, 400); scene.add(light);
    controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = false;
    controls.minDistance = 35; controls.maxDistance = 2600; controls.maxPolarAngle = Math.PI * .49;
    controls.addEventListener('change', render);
    function resize() {
      const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); render();
    }
    observer = new ResizeObserver(resize); observer.observe(host); resize();
    document.addEventListener('visibilitychange', render);
    onProgress('Loading 3D reference…');
    const metadataResponse = await fetch(metadataURL, { signal });
    if (!metadataResponse.ok) throw new Error('3D reference unavailable');
    const meta = await metadataResponse.json(); signal.throwIfAborted();
    const response = await fetch(meta.binary, { signal });
    if (!response.ok) throw new Error('3D geometry unavailable');
    const packed = await response.arrayBuffer(); signal.throwIfAborted();
    onProgress('Preparing geometry…');
    const bytes = new Uint8Array(packed);
    const buffer = bytes[0] === 0x1f && bytes[1] === 0x8b
      ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : packed;
    signal.throwIfAborted();
    const fields = decodeGeometry(meta, buffer), origin = meta.origin, unit = meta.unit;
    const labelScale = meta.labelScale || 36;
    controls.minDistance = meta.minDistance || 35;
    const terrainData = terrainMesh(meta, fields);
    const terrain = terrainData ? new THREE.Mesh(geometry(terrainData.positions, terrainData.indices), material(0x756b4f)) : null;
    if(terrain)scene.add(terrain);
    const positions = new Float32Array(fields.tri_pos.length);
    for (let i = 0; i < positions.length; i += 3) positions.set([origin[0] + fields.tri_pos[i] * unit, origin[1] + fields.tri_pos[i + 1] * unit, -(origin[2] + fields.tri_pos[i + 2] * unit)], i);
    const triangles = new THREE.Mesh(geometry(positions), material(0x98a88f)); scene.add(triangles);
    const boxGeometry = new THREE.BoxGeometry(1, 1, 1); geometries.add(boxGeometry);
    const boxes = new THREE.InstancedMesh(boxGeometry, material(0xb7c3ac), meta.boxes);
    const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
    for (let i = 0; i < meta.boxes; i++) {
      const p = i * 3, q = i * 4;
      position.set(origin[0] + fields.box_pos[p] * unit, origin[1] + fields.box_pos[p + 1] * unit, -(origin[2] + fields.box_pos[p + 2] * unit));
      quaternion.set(-fields.box_rot[q] / 32767, -fields.box_rot[q + 1] / 32767, fields.box_rot[q + 2] / 32767, fields.box_rot[q + 3] / 32767).normalize();
      scale.set(fields.box_size[p] / 100, fields.box_size[p + 1] / 100, fields.box_size[p + 2] / 100);
      boxes.setMatrixAt(i, matrix.compose(position, quaternion, scale));
    }
    boxes.instanceMatrix.needsUpdate = true; boxes.computeBoundingSphere(); scene.add(boxes);
    const outlines = new THREE.Group(); scene.add(outlines);
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xd5f839 }); materials.add(lineMaterial);
    for (const ref of Object.values(meta.places)) if (ref.footprintRect) {
      const [x0, z0, x1, z1] = ref.footprintRect, angle = ref.yaw * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
      const corners = [[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z]) => new THREE.Vector3(ref.x + x*c + z*s, ref.height + .6, -(ref.z - x*s + z*c)));
      const g = new THREE.BufferGeometry().setFromPoints(corners); geometries.add(g); outlines.add(new THREE.LineLoop(g, lineMaterial));
    }
    const labels = new THREE.Group(); scene.add(labels);
    const pointGeometry = new THREE.BufferGeometry(); geometries.add(pointGeometry);
    const pointMaterial = new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, depthTest: false }); materials.add(pointMaterial);
    const pointMesh = new THREE.Points(pointGeometry, pointMaterial); pointMesh.renderOrder = 2; scene.add(pointMesh);
    const highlightMaterial = new THREE.SpriteMaterial({ color: 0xd5f839, depthTest: false }); materials.add(highlightMaterial);
    const highlight = new THREE.Sprite(highlightMaterial); highlight.scale.set(labelScale/3,labelScale/3,1); highlight.visible = false; highlight.renderOrder = 3; scene.add(highlight);
    function world(object) {
      return referencePosition(object,meta,fields);
    }
    function labelTexture(text) {
      if (textures.has(text)) return textures.get(text);
      const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 80;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#202b20'; ctx.fillRect(10,6,108,68);
      ctx.strokeStyle = '#d5f839'; ctx.lineWidth = 3; ctx.strokeRect(10,6,108,68);
      ctx.font = 'bold 42px sans-serif'; ctx.fillStyle = '#e2ff76'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text,64,41);
      const t = new THREE.CanvasTexture(canvas); textures.set(text,t); return t;
    }
    function update({ places, points, notes = [], selection, types }) {
      if (disposed) return;
      for (const child of [...labels.children]) { labels.remove(child); materials.delete(child.material); child.material.dispose(); }
      for (const object of [...places, ...notes]) {
        const isNote = typeof object.title === 'string';
        const p = world(object), text = isNote ? 'N' : object.plotNumber ? String(object.plotNumber) : object.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
        const m = new THREE.SpriteMaterial({ map:labelTexture(text), depthTest:false }); materials.add(m);
        const sprite = new THREE.Sprite(m); sprite.position.set(p.x,p.y+labelScale/3,-p.z); sprite.scale.set(labelScale,labelScale*22/36,1);
        sprite.userData = { id:object.id, kind:isNote?'note':'place' }; sprite.renderOrder = 4; labels.add(sprite);
      }
      objects = points;
      const coords = new Float32Array(points.length*3), colors = new Float32Array(points.length*3), color = new THREE.Color();
      for (let i = 0; i < points.length; i++) { const p = world(points[i]); coords.set([p.x,p.y+2,-p.z],i*3); color.set(types.find(t=>t.id===points[i].type)?.color || '#f4e9ae'); color.toArray(colors,i*3); }
      pointGeometry.dispose(); pointGeometry.setAttribute('position',new THREE.BufferAttribute(coords,3)); pointGeometry.setAttribute('color',new THREE.BufferAttribute(colors,3)); if(points.length)pointGeometry.computeBoundingSphere();
      selected = selection; highlight.visible = Boolean(selection);
      if (selection) { const p = world(selection); highlight.position.set(p.x,p.y+labelScale/7,-p.z); }
      render();
    }
    function focus(object) {
      if (!object || disposed) return;
      const p = world(object),offset = new THREE.Vector3(140,185,170).normalize().multiplyScalar(meta.focusDistance || 288);
      controls.target.set(p.x,p.y,-p.z);camera.position.copy(controls.target).add(offset);controls.update();render();
    }
    function reset(top = false) {
      const target = meta.view?.target || [0,15,meta.terrain ? (meta.terrain.zs[0]+meta.terrain.zs.at(-1))/2+origin[2] : 0];
      controls.target.set(target[0],target[1],-target[2]);
      const offset = top ? new THREE.Vector3(0,1,.00001) : new THREE.Vector3(1,1,1.05).normalize();
      camera.position.copy(controls.target).add(offset.multiplyScalar((meta.view?.dist || 1700)*Math.max(1,1/camera.aspect)));
      controls.update();render();
    }
    const raycaster = new THREE.Raycaster(); raycaster.params.Points.threshold = labelScale/5;
    let start;
    renderer.domElement.addEventListener('pointerdown', e => { start = [e.clientX,e.clientY]; });
    renderer.domElement.addEventListener('pointerup', e => {
      if (!active || !start || Math.hypot(e.clientX-start[0],e.clientY-start[1])>5 || e.button!==0) return;
      const rect = renderer.domElement.getBoundingClientRect(); raycaster.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);
      const hit = labels.visible && raycaster.intersectObjects(labels.children)[0]; if (hit) { onSelect(hit.object.userData.kind,hit.object.userData.id); return; }
      const point = pointMesh.visible && raycaster.intersectObject(pointMesh)[0]; if (point && objects[point.index]) { onSelect('point',objects[point.index].id); return; }
      const surface = terrain ? raycaster.intersectObject(terrain)[0] : raycaster.intersectObjects([triangles,boxes])[0];
      if (surface) { const p = worldToMap({ x:surface.point.x,z:-surface.point.z },meta); if(p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1)onMapClick(p); }
    });
    signal.throwIfAborted(); reset();
    const stats = { boxes:meta.boxes, triangles:meta.triangles, terrainSamples:meta.terrain ? meta.terrain.nx*meta.terrain.nz : 0, packedBytes:meta.packedBytes };
    return {
      update, focus, reset, dispose, stats,
      setActive(value) { active=value; controls.enabled=value; if(value){resize();render();}else{cancelAnimationFrame(frame);frame=0;} },
      zoom(factor) { camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target); controls.update();render(); },
      setLayer(layer,value) { const object=({ terrain, buildings:triangles, boxes, labels, points:pointMesh })[layer]; if(object)object.visible=value; if(layer==='buildings')boxes.visible=value;render(); },
      cut(height) { const planes=height===null?[]:[new THREE.Plane(new THREE.Vector3(0,-1,0),height)]; for(const object of [terrain,triangles,boxes])if(object)object.material.clippingPlanes=planes;render(); },
      roofOff() { const ref=selected&&meta.places[selected.id]; if(!ref?.top)return null; const height=Math.max(ref.height+1,ref.top-1.5);this.cut(height);return height; },
    };
  } catch(error) { dispose(); throw error; }
}
