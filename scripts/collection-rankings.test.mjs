import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankCollections,selectRankings} from '../src/lib/collection-rankings.ts';

import {readCounts,progressPrefix} from '../src/lib/collection-progress.ts';

const data = name => JSON.parse(readFileSync(new URL('../src/data/'+name,import.meta.url),'utf8'));
const items=new Map(data('tool-game-data.json').items.map(item=>[item.id,item]));
const index={};
const sets=data('collection-sets.json').map(s=>{
  const code=String(index[s.tier]=(index[s.tier]??0)+1).padStart(2,'0');
  return {...s,id:s.tier.toLowerCase()+'-'+code, code,reward:{sale:items.get(s.reward).sellBase},
    parts:Object.entries(s.items).map(([id,need])=>({id,need,name:items.get(id).name,buy:items.get(id).buyPrice,sale:items.get(id).sellBase}))};
});

test('tiers, stable ties, ingredient search and real packing gain',()=>{
  const rows=rankCollections(sets);
  const leaders=['Basic','Additional','Special','Unique'].map(t=>selectRankings(rows,false,t,'','gain')[0].gain);
  assert.deepEqual(leaders,[48874,48770,140940,431170]);
  assert.equal(selectRankings(rows,false,'All tiers','sKyDrAgOn','gain')[0].set.id,'unique-01');
  assert.equal(selectRankings(rows,false,'Basic','','crate')[0].set.id,'basic-01');
});
test('personal rankings use only recorded quantities, clamped per recipe',()=>{
  const entries={'basic-05:earrings_3':'1','basic-05:watch_1':'1','basic-05:jewelry_pouch_1':'6','basic-01:alcohol_1':'999','basic-02:car_parts_parts_6':'NaN'};
  const saved=readCounts(sets,{getItem:k=>entries[k.slice(progressPrefix.length)]??null});
  const mine=selectRankings(rankCollections(sets,saved),true,'All tiers','','missing');
  assert.deepEqual(mine.map(r=>r.set.id),['basic-05','basic-01']);
  assert.equal(mine[0].budget,2265);assert.equal(mine[0].missing,5);assert.equal(mine[1].have,1);
});
test('unknown reference values sort after complete estimates',()=>{
  const set=sets[4];
  const changed={...set,id:'unpriced',reward:{sale:null},parts:set.parts.map(p=>({...p,buy:null}))};
  const rows=rankCollections([changed,set]);
  assert.equal(selectRankings(rows,false,'All tiers','','gain')[1].gain,null);
  assert.equal(selectRankings(rows,false,'All tiers','','budget')[1].budget,null);
});
