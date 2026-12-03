import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { projectItems } from '../src/lib/item-history.mjs';

const directory = resolve('src/data/snapshots');
const itemPath = 'src/data/items.json';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function readManifest(date) {
  const manifest = JSON.parse(readFileSync(join(directory,date+'.json'),'utf8'));
  if (manifest.capturedOn!==date || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isInteger(manifest.gameBuild) || !manifest.gameVersion) throw Error('Invalid capture metadata: '+date);
  const dataset=manifest.datasets.find(d=>d.path===itemPath);
  if (!dataset || !/^[a-f\d]{40}$/.test(manifest.releaseCommit)) throw Error('Missing pinned item dataset: '+date);
  return {manifest,dataset};
}
function verify(bytes,dataset) {
  if (digest(bytes)!==dataset.sha256) throw Error('Item checksum mismatch');
  return projectItems(JSON.parse(bytes),dataset.count);
}
export function readItemArchive() {
  const files=readdirSync(directory).filter(f=>/^\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
  if (!files.length) throw Error('No verified item baseline');
  return files.map(file=>{
    const date=file.slice(0,10);
    const {manifest,dataset}=readManifest(date);
    const items=verify(readFileSync(join(directory,'items',file)),dataset);
    return {date,build:manifest.gameBuild,version:manifest.gameVersion,items};
  });
}
function freeze(date,bytes) {
  mkdirSync(join(directory,'items'),{recursive:true});
  const path=join(directory,'items',date+'.json');
  if (!existsSync(path)) writeFileSync(path,bytes,{flag:'wx'});
  else if (digest(readFileSync(path))!==digest(bytes)) throw Error('Existing snapshot differs: '+date);
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [mode,date]=process.argv.slice(2);
  if (mode==='--restore' && /^\d{4}-\d\d-\d\d$/.test(date)) {
    const {manifest,dataset}=readManifest(date);
    const bytes=execFileSync('git',['show',manifest.releaseCommit+':'+itemPath]);
    verify(bytes,dataset);
    freeze(date,bytes);
  } else if (mode==='--capture') {
    const previous=readItemArchive().at(-1);
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
    const bytes=execFileSync('git',['show',commit+':'+itemPath]);
    const rows=JSON.parse(bytes);
    const info=JSON.parse(execFileSync('git',['show',commit+':src/data/tool-game-data.json'],{maxBuffer:16*1024*1024}));
    const dataset={path:itemPath,count:rows.length,sha256:digest(bytes)};
    verify(bytes,dataset);
    if (!Number.isInteger(info.build) || !info.gameVersion) throw Error('Missing verified build metadata');
    if (today<=previous.date) {
      if(today===previous.date && readManifest(today).dataset.sha256===dataset.sha256) process.exit(0);
      throw Error('An immutable capture already covers this date');
    }
    if(rows.length<previous.items.length*0.9) throw Error('Large catalog drop. Review the source and prepare a verified manifest before capture.');
    freeze(today,bytes);
    writeFileSync(join(directory,today+'.json'),JSON.stringify({capturedOn:today,timezone:'America/Los_Angeles',releaseCommit:commit,gameVersion:info.gameVersion,gameBuild:info.build,dataReviewedOn:info.reviewed,datasets:[dataset]},null,2)+'\n',{flag:'wx'});
  } else if (mode!=='--check') throw Error('Use --check, --capture or --restore YYYY-MM-DD');
  console.log('Verified item captures:',readItemArchive().length);
}
