import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectItems,compareRecords,priceDifference,itemSeries} from '../src/lib/item-history.mjs';
import {readItemArchive} from './item-archive.mjs';
const record={id:'test',slug:'test',name:'Test',category:'goods',categoryName:'Goods',priceMin:0,priceMax:15,rarity:null};
const snap=(...items)=>({items});
test('archive checksum, count and schema are valid; original gold baseline survives later imports',()=>{
 const base=readItemArchive().find(s=>s.date==='2026-12-02');
 assert.equal(base.items.length,563);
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
