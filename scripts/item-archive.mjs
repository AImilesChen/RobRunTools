import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { projectItems, archiveCatalog } from '../src/lib/item-history.mjs';

const directory = resolve('src/data/snapshots');
const itemPath = 'src/data/items.json';
const toolPath = 'src/data/tool-game-data.json';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const captureKey = /^\d{4}-\d\d-\d\d(?:~\d{13})?$/;
const rawAt = (commit,path) => execFileSync('git',['show',commit+':'+path],{maxBuffer:32*1024*1024});

function manifestFor(key) {
  if (!captureKey.test(key)) throw Error('Invalid snapshot key');
  const m = JSON.parse(readFileSync(join(directory,key+'.json')));
  if (m.capturedOn !== key.split('~')[0] || !Number.isInteger(m.gameBuild) || !m.gameVersion || !/^[a-f\d]{40}$/.test(m.releaseCommit)) throw Error('Invalid capture metadata: '+key);
  return m;
}
function dataset(m,path) {
  const entry = m.datasets.find(d => d.path === path);
  if (!entry || !/^[a-f\d]{64}$/.test(entry.sha256) || !Number.isInteger(entry.count) || entry.count <= 0) throw Error('Invalid capture dataset: '+path);
  return entry;
}
function verified(bytes,entry) {
  if (digest(bytes) !== entry.sha256) throw Error('Checksum mismatch: '+entry.path);
  return JSON.parse(bytes);
}
function toolFile(entry) {
  return join(directory,'tool-data',entry.sha256+'.json.gz');
}
function materialize(key,m) {
  const base = dataset(m,itemPath), tools = dataset(m,toolPath);
  const rows = projectItems(verified(readFileSync(join(directory,'items',key+'.json')),base),base.count);
  const info = verified(gunzipSync(readFileSync(toolFile(tools))),tools);
  if (info.items.length !== tools.count || info.build !== m.gameBuild || info.gameVersion !== m.gameVersion) throw Error('Tool metadata mismatch: '+key);
  return {date:key,releaseCommit:m.releaseCommit,build:m.gameBuild,version:m.gameVersion,items:archiveCatalog(rows,info.items)};
}
export function readItemArchive() {
  const keys = readdirSync(directory).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)).filter(k=>captureKey.test(k)).sort();
  if (!keys.length) throw Error('No verified item baseline');
  return keys.map(key=>materialize(key,manifestFor(key)));
}
function saveFiles(key,base,tools,toolEntry) {
  mkdirSync(join(directory,'items'),{recursive:true});
  mkdirSync(join(directory,'tool-data'),{recursive:true});
  const path = join(directory,'items',key+'.json');
  if (!existsSync(path)) writeFileSync(path,base,{flag:'wx'});
  if (digest(readFileSync(path)) !== digest(base)) throw Error('Immutable snapshot differs: '+key);
  const target = toolFile(toolEntry);
  if (!existsSync(target)) writeFileSync(target,gzipSync(tools),{flag:'wx'});
  verified(gunzipSync(readFileSync(target)),toolEntry);
}
function capture() {
  const latest = readItemArchive().at(-1);
  const previous = manifestFor(latest.date);
  const commit = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const base = rawAt(commit,itemPath), tools = rawAt(commit,toolPath);
  const rows = JSON.parse(base), info = JSON.parse(tools);
  const baseEntry = {path:itemPath,count:rows.length,sha256:digest(base)};
  const toolEntry = {path:toolPath,count:info.items.length,sha256:digest(tools)};
  const records = archiveCatalog(projectItems(rows,rows.length),info.items);
  if (!Number.isInteger(info.build) || !info.gameVersion || records.length < latest.items.length*0.9 || rows.length < dataset(previous,itemPath).count*0.9 || info.items.length < dataset(previous,toolPath).count*0.9) throw Error('Review incomplete capture or build metadata');
  if (baseEntry.sha256===dataset(previous,itemPath).sha256 && toolEntry.sha256===dataset(previous,toolPath).sha256) return;
  const now = new Date();
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const key = today===previous.capturedOn ? today+'~'+now.getTime() : today;
  if (key <= latest.date) throw Error('Capture timestamp precedes latest record');
  saveFiles(key,base,tools,toolEntry);
  const m = {capturedOn:today,timezone:'America/Los_Angeles',releaseCommit:commit,gameVersion:info.gameVersion,gameBuild:info.build,dataReviewedOn:info.reviewed,datasets:[baseEntry,toolEntry]};
  writeFileSync(join(directory,key+'.json'),JSON.stringify(m,null,2)+'\n',{flag:'wx'});
}
export function checkCurrent() {
  const latest=readItemArchive().at(-1);
  const rows=JSON.parse(readFileSync(itemPath));
  const tools=JSON.parse(readFileSync(toolPath));
  const current=archiveCatalog(projectItems(rows,rows.length),tools.items);
  const byId=new Map(latest.items.map(r=>[r.id,r]));
  const differences=current.filter(r=>JSON.stringify(r)!==JSON.stringify(byId.get(r.id))).map(r=>r.id);
  const currentIds=new Set(current.map(r=>r.id));
  differences.push(...latest.items.filter(r=>!currentIds.has(r.id)).map(r=>r.id));
  if(differences.length || tools.build!==latest.build || tools.gameVersion!==latest.version) {
    throw Error('Current catalog differs from reviewed history. Review the snapshot before release. IDs: '+differences.slice(0,20).join(', '));
  }
  console.log('Reviewed history covers',new Set(current.map(r=>r.slug)).size,'catalog pages and',current.length,'records.');
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [mode,key]=process.argv.slice(2);
  if (mode==='--restore') {
    const m=manifestFor(key), base=rawAt(m.releaseCommit,itemPath), tools=rawAt(m.releaseCommit,toolPath);
    verified(base,dataset(m,itemPath)); verified(tools,dataset(m,toolPath));
    saveFiles(key,base,tools,dataset(m,toolPath));
  } else if (mode==='--capture') capture();
  else if (mode==='--check-current') checkCurrent();
  else if (mode!=='--check') throw Error('Use --check, --capture or --restore <capture key>');
  console.log('Verified item captures:',readItemArchive().length);
}
