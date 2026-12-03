import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {collectionTotals} from '../src/lib/collection-totals.ts';

const read = name => JSON.parse(readFileSync(new URL('../src/data/'+name,import.meta.url),'utf8'));
const sets = read('collection-sets.json');
const items = new Map(read('tool-game-data.json').items.map(item=>[item.id,item]));
const sample = {parts:Object.entries(sets[4].items).map(([id,need])=>({
  id, need, buy:items.get(id).buyPrice, sale:items.get(id).sellBase
}))};

test('34 distinct recipes have known ingredients and valid cargo rewards',()=>{
  assert.equal(new Set(sets.map(s=>s.reward)).size,34);
  assert.deepEqual(['Basic','Additional','Special','Unique'].map(t=>sets.filter(s=>s.tier===t).length),[7,7,10,10]);
  for(const s of sets){
    assert.ok(items.get(s.reward).sellBase>0);
    for(const [id,qty] of Object.entries(s.items)){assert.ok(items.has(id));assert.ok(Number.isInteger(qty)&&qty>0);}
  }
});
test('jewelry example distinguishes units, missing types, budget and loose value',()=>{
  const tally=collectionTotals(sample,{earrings_3:1,watch_1:1,jewelry_pouch_1:6});
  assert.deepEqual([tally.need,tally.units,tally.missing.length,tally.budget,tally.loose],[13,5,2,2265,2548]);
});
test('handles invalid quantities, full sets and missing prices',()=>{
  const tally=collectionTotals(sample,{earrings_3:-5,watch_1:Infinity,jewelry_pouch_1:400});
  assert.deepEqual(tally.rows.map(p=>p.have),[0,1,0,10]);
  assert.equal(collectionTotals(sample,sets[4].items).budget,0);
  const partial=collectionTotals({parts:[{id:'a',need:1,buy:null,sale:null},{id:'b',need:2,buy:12,sale:0}]},{});
  assert.deepEqual([partial.budget,partial.unknown,partial.loose],[24,1,null]);
});
