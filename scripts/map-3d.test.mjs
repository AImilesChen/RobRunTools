import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { decodeGeometry, sampleGround, mapToWorld, worldToMap, terrainMesh, referencePosition } from '../src/lib/map-3d-geometry.mjs';
import { readMapState, writeMapState } from '../src/lib/map-query.mjs';
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const json = path => JSON.parse(read(path));
const configs = json('src/data/map-3d.json');
const places = json('src/data/map-places.json');
function snapshot(id) {
  const meta=json('public'+configs[id].metadata), packed=read('public'+meta.binary);
  assert.equal(createHash('sha256').update(packed).digest('hex'),meta.binarySha256);
  const decoded=gunzipSync(packed);const buffer=decoded.buffer.slice(decoded.byteOffset,decoded.byteOffset+decoded.byteLength);
  return {meta,buffer,fields:decodeGeometry(meta,buffer)};
}
test('production compressed samples decode with valid topology and stable place IDs',()=>{
  for(const id of Object.keys(configs)){
    const {meta,fields}=snapshot(id);const terrain=terrainMesh(meta,fields);
    assert.ok(configs[id].bytes<700000);
    if(meta.terrain){
      assert.equal(terrain.positions.length,meta.terrain.nx*meta.terrain.nz*3);
      assert.ok(terrain.positions.every(Number.isFinite));
      assert.ok(terrain.indices.every(i=>i<terrain.positions.length/3));
    }else assert.equal(terrain,null);
    for(const key of Object.keys(meta.places))assert.ok(places.some(p=>p.id===key&&p.mapId===id));
  }
});
test('motel and Sales Center align independently named services with the preserved map IDs',()=>{
  const regions=json('raw-data/map-3d-regional-alignment.json').maps;
  assert.deepEqual(Object.keys(configs).sort(),['looty-bay','motel','prison','sales-center','settlements']);
  for(const id of ['motel','sales-center']){
    const {meta}=snapshot(id);const region=regions.find(r=>r.mapId===id);
    assert.ok(region.matches.length>=4);
    for(const match of region.matches){
      const p=places.find(p=>p.id===match.placeId),projected=mapToWorld(p,meta),ref=meta.places[p.id];
      assert.ok(Math.hypot(projected.x-ref.x,projected.z-ref.z)<.25);
      assert.deepEqual(ref,{x:match.source.x,z:match.source.z});
    }
  }
});
test('Prison decodes without a terrain grid and keeps the known tattoo coordinate',()=>{
  const {meta,fields,buffer}=snapshot('prison');
  assert.equal(meta.terrain,null);assert.equal(terrainMesh(meta,fields),null);
  assert.equal(sampleGround(meta,fields,0,0),9.675);
  const p=places.find(p=>p.id==='prison-tattoo-artist');
  assert.deepEqual(referencePosition(p,meta,fields),{x:9.6,z:1.5,y:9.675});
  assert.equal(meta.view.dist,70);assert.equal(meta.labelScale,3);
  assert.throws(()=>decodeGeometry({...meta,groundHeight:undefined},buffer),/Missing indoor floor height/);
});
test('all 31 settlement heights and normalized coordinates agree with the real height grid',()=>{
  const {meta,fields}=snapshot('settlements');
  for(const plot of json('raw-data/settlement-reference.json').plots){
    assert.ok(Math.abs(sampleGround(meta,fields,plot.x,plot.z)-plot.height)<1e-5);
    const p=places.find(p=>p.id==='settlement-plot-'+plot.number);const pos=mapToWorld(p,meta);
    assert.ok(Math.hypot(pos.x-plot.x,pos.z-plot.z)<.01);
    const roundtrip=worldToMap(pos,meta);assert.ok(Math.abs(roundtrip.u-p.u)<1e-10&&Math.abs(roundtrip.v-p.v)<1e-10);
  }
});
test('city named positions use source building coordinates and preserve numbered cottage IDs',()=>{
  const {meta}=snapshot('looty-bay');
  assert.equal(Object.keys(meta.places).length,28);
  assert.equal(meta.places['looty-bay-bank'].x,338);
  assert.equal(meta.places['looty-bay-bank'].z,386.3);
  for(const key of ['loraine-house-ne','loraine-house-se','cottage'])assert.ok(meta.places[key].levels.length);
});
test('imported notes use their own coordinates even when IDs match a named building',()=>{
  const {meta,fields}=snapshot('looty-bay');
  for(const id of ['custom-imported-note','looty-bay-bank']){
    const note={id,title:'My imported note',u:.5,v:.5};
    const expected=mapToWorld(note,meta),actual=referencePosition(note,meta,fields);
    assert.equal(actual.x,expected.x);assert.equal(actual.z,expected.z);
    assert.equal(actual.y,sampleGround(meta,fields,expected.x,expected.z));
    assert.notEqual(actual.x,meta.places['looty-bay-bank'].x);
  }
});
test('malformed, truncated and wrongly typed geometry fails before GPU allocation',()=>{
  const {meta,buffer}=snapshot('settlements');
  assert.throws(()=>decodeGeometry(meta,buffer.slice(0,10)),/size mismatch/);
  assert.throws(()=>decodeGeometry({...meta,box_pos:{...meta.box_pos,offset:buffer.byteLength}},buffer),/Invalid geometry field/);
  assert.throws(()=>decodeGeometry({...meta,triangles:0},buffer),/Mesh count mismatch/);
  assert.throws(()=>decodeGeometry({...meta,box_pos:{...meta.box_pos,type:'f64'}},buffer),/Invalid geometry field/);
});
test('3D shared links preserve selection and filters; arbitrary modes fall back to 2D',()=>{
  const options={placeIds:['looty-bay-bank'],pointIds:[],typeIds:['s-safe'],districts:['Downtown']};
  const state=readMapState('#view=3d&place=looty-bay-bank&types=&q=bank',options);
  const restored=readMapState(writeMapState(state,options),options);
  assert.equal(restored.view,'3d');assert.equal(restored.place,'looty-bay-bank');assert.deepEqual(restored.types,[]);assert.equal(restored.q,'bank');
  assert.equal(readMapState('#view=other',options).view,'2d');
  const direct={...options,defaultView:'3d'};
  assert.equal(readMapState('',direct).view,'3d');
  assert.equal(readMapState(writeMapState({...state,view:'2d'},direct),direct).view,'2d');
});
