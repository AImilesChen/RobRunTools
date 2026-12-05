import assert from 'node:assert/strict';
import {readItemArchive} from './item-archive.mjs';
import {compareRecords,hasQuote,historyAnchor} from '../src/lib/item-history.mjs';

const archive=readItemArchive();
const latest=archive.at(-1);
const origin=process.argv[2] || 'https://robrun.win';
async function page(path) {
  const res=await fetch(new URL(path,origin),{signal:AbortSignal.timeout(15000),headers:{'Cache-Control':'no-cache'}});
  assert.equal(res.status,200,path);
  return res.text();
}
const html=await page('/updates/changes/');
assert.ok(html.includes('data-latest-capture="'+latest.date+'"') && html.includes('data-capture-source="'+latest.releaseCommit+'"'),'Published archive is behind main');
const changes=compareRecords(archive.at(-2),latest);
const sample=changes.find(r=>hasQuote(r.right))?.right ?? latest.items.find(hasQuote);
const detail=await page('/items/'+sample.slug+'/');
assert.ok(detail.includes('id="'+historyAnchor(sample)+'"'),'Missing history anchor on published item page');
console.log('Verified live archive',latest.date,latest.releaseCommit,'and',sample.slug);
