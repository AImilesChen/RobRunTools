import {test} from 'node:test';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,writeFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {archiveCatalog,catalogVariants,hasQuote,packArchive,unpackArchive,projectItems,compareRecords,priceDifference,itemSeries} from '../src/lib/item-history.mjs';
import {readItemArchive} from './item-archive.mjs';
const record={id:'test',slug:'test',name:'Test',category:'goods',categoryName:'Goods',priceMin:0,priceMax:15,rarity:null};
const snap=(...items)=>({items});
test('archive checksum, count and schema are valid; original gold baseline survives later imports',()=>{
 const base=readItemArchive().find(s=>s.date==='2026-12-02');
 assert.equal(new Set(base.items.map(i=>i.slug)).size,575);
 assert.equal(base.items.find(r=>r.id==='gold_bar_1').priceMin,52000);
});
test('incomplete, malformed and duplicate snapshots fail before comparison',()=>{
 for(const input of [[],[record,record],[{...record,priceMin:-1}],[{...record,priceMax:undefined}],[{...record,priceMin:20}],[{...record,id:''}]])assert.throws(()=>projectItems(input,input.length));
 assert.throws(()=>projectItems([record],2));
});
test('same name variants remain distinct; simultaneous changes and unknown prices survive',()=>{
 const old=snap(record,{...record,id:'gone'});
 const current=snap({...record,priceMax:null,rarity:'epic'},{...record,id:'new'});
 const rows=compareRecords(old,current);
 assert.deepEqual(rows.map(r=>r.kinds),[['Price','Attribute'],['Added'],['Removed']]);
 assert.deepEqual(rows[0].changed,['priceMax','rarity']);
 assert.deepEqual(compareRecords(current,current),[]);
 assert.equal(compareRecords(null,old)[0].kinds[0],'Baseline');
 assert.equal(priceDifference(null,5),null);assert.equal(priceDifference(0,5).percent,null);
 assert.equal(priceDifference(10,0).percent,'-100%');
 assert.deepEqual(itemSeries([old,current],'gone').map(p=>!!p.record),[true,false]);
});

test('reviewed rebuilds separate catalog corrections from listed prices',()=>{
  const archive=readItemArchive();
  const older=archive.find(s=>s.date==='2026-12-02'), newer=archive.find(s=>s.date==='2026-12-04');
  assert.equal(older.build,newer.build);
  const changes=compareRecords(older,newer);
  assert.equal(changes.length,3);
  assert.ok(changes.every(row=>row.changed.join(',')==='faceValue'));
  assert.equal(newer.items.find(i=>i.id==='usb_1_full').baseSale,200000);
  assert.equal(newer.items.find(i=>i.id==='usb_1_full').priceMin,null);
  assert.equal(compareRecords(newer,newer).length,0);
});
test('every public variant has a distinct archive row, missing quotes stay missing',()=>{
  const tool={id:'sample_full',available:true,sellable:true,channel:'goods',category:'Sell',name:'Sample',rarity:'epic',sellBase:50};
  const base=[{...record,priceMin:null,priceMax:null}];
  assert.equal(catalogVariants(base,[tool]).length,1);
  const rows=archiveCatalog(base,[tool]);
  assert.equal(rows.length,2);
  assert.equal(hasQuote(rows[0]),false);
  assert.equal(hasQuote(rows[1]),true);
  assert.throws(()=>archiveCatalog(base,[tool,tool]));
  const newer=snap({...rows[0],priceMax:0},rows[1]);
  const [change]=compareRecords(snap(...rows),newer);
  assert.deepEqual(change.changed,['priceMax']);
  assert.equal(hasQuote(change.right),true);
});

test('client snapshots preserve unchanged, removed and reappearing rows',()=>{
  const original=[snap(record),snap({...record,priceMax:20}),snap(),snap(record)];
  assert.deepEqual(unpackArchive(packArchive(original)),original);
  assert.deepEqual(packArchive([snap(record),snap(record)])[1].changed,[]);
});

test('capture retries are idempotent; same-day changes survive and stale releases fail',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'robrun-history-test-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd,stdio:'pipe'}).toString().trim();
  const run=mode=>execFileSync(process.execPath,[resolve('scripts/item-archive.mjs'),mode],{cwd,stdio:'pipe'});
  const dir=join(cwd,'src/data'), archive=join(dir,'snapshots');
  mkdirSync(join(archive,'items'),{recursive:true});
  mkdirSync(join(archive,'tool-data'));
  git('init','-q');git('config','core.autocrlf','false');
  const commit=()=>{git('add','src/data/items.json','src/data/tool-game-data.json');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','Fixture input');};
  const itemFile=join(dir,'items.json'),toolFile=join(dir,'tool-game-data.json');
  const rows=[record];
  const tool={id:'tool',catalogId:'test',sellable:true,channel:'goods',sellBase:10};
  writeFileSync(itemFile,JSON.stringify(rows));
  const writeTool=()=>writeFileSync(toolFile,JSON.stringify({build:5,gameVersion:'test',items:[tool]}));
  writeTool();commit();
  const datasets=[itemFile,toolFile].map((file,i)=>({path:i?'src/data/tool-game-data.json':'src/data/items.json',count:1,sha256:createHash('sha256').update(readFileSync(file)).digest('hex')}));
  writeFileSync(join(archive,'2000-01-01.json'),JSON.stringify({capturedOn:'2000-01-01',gameBuild:5,gameVersion:'test',releaseCommit:git('rev-parse','HEAD'),datasets}));
  writeFileSync(join(archive,'items','2000-01-01.json'),readFileSync(itemFile));
  writeFileSync(join(archive,'tool-data',datasets[1].sha256+'.json.gz'),gzipSync(readFileSync(toolFile)));
  const count=()=>readdirSync(archive).filter(f=>f.endsWith('.json')).length;
  run('--capture');assert.equal(count(),1);
  for(const [amount,n] of [[20,2],[30,3]]) {
    tool.sellBase=amount;writeTool();commit();
    assert.throws(()=>run('--check-current'));
    run('--capture');run('--capture');run('--check-current');assert.equal(count(),n);
  }
});
