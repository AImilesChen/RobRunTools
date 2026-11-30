import test from 'node:test';
import assert from 'node:assert/strict';
import {faqQuestions,faqCategories,faqById,faqSources,faqQuickIds,faqHomeIds,faqSearchEntries} from '../src/lib/faq-content.mjs';
import {searchFaq,readFaqLocation,faqLink,faqQueryUrl,normalizeFaq} from '../src/lib/faq-model.mjs';

test('all answers are addressable, attributed and connected to a real next step',()=>{
 assert.equal(faqQuestions.length,32);assert.equal(faqById.size,32);assert.equal(faqCategories.length,6);
 assert.deepEqual(faqCategories.map(c=>faqQuestions.filter(q=>q.category===c.id).length),[5,6,5,5,5,6]);
 for(const q of faqQuestions){assert.match(q.id,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);assert.ok(q.answer.length>50);assert.ok(q.related.length);assert.ok(q.refs.length);assert.equal(q.reviewed,'2026-11-30');for(const key of q.refs)assert.ok(faqSources[key]);}
 for(const id of [...faqQuickIds,...faqHomeIds])assert.ok(faqById.has(id));
 for(const q of faqSearchEntries){assert.ok(q.href.startsWith('/faq/#'));assert.ok(faqById.has(q.href.split('#')[1]));}
});
test('normal search language, spelling variants and common error-code formats resolve useful answers',()=>{
 for(const [query,id]of [['selling loot','sell-loot'],['How do I sell cargo?','sell-cargo'],['How do I reset my server?','server-wipe'],['lost favourites','move-device'],['backup saved plans','move-device'],['E-0408','connection-errors'],['e0501','connection-errors'],['mouse stuttering','low-fps'],['bank account','bank-account']])assert.ok(searchFaq(query).ids.includes(id),query);
 assert.equal(normalizeFaq(' E-0401 '),normalizeFaq('e0401'));
 assert.ok(searchFaq('completelynonexistenttopic').total===0);assert.equal(searchFaq('<script>alert(1)</script>').total,0);
});
test('topic filtering keeps other category match counts usable and all-answers resets correctly',()=>{
 const all=searchFaq('wipe'),server=searchFaq('wipe','servers');assert.ok(all.total>server.total);assert.ok(server.results.every(q=>q.category==='servers'));assert.deepEqual(server.counts,all.counts);
 assert.equal(searchFaq('','all').total,32);assert.equal(searchFaq('','technical').total,5);assert.equal(searchFaq('','not-a-topic').topic,'all');
});
test('a direct question link clears incompatible filters instead of hiding its target',()=>{
 for(const href of ['https://robrun.win/faq/?q=weapons&topic=technical#saved-data','https://robrun.win/faq/?topic=site#saved-data']){
  const state=readFaqLocation(href);assert.equal(state.target,'saved-data');assert.equal(state.query,'');assert.equal(state.topic,'all');assert.equal(state.total,32);assert.ok(state.ids.includes(state.target));
 }
 const state=readFaqLocation('https://robrun.win/faq/?q=mouse&topic=technical#not-an-id');assert.equal(state.target,null);assert.equal(state.query,'mouse');assert.ok(state.ids.includes('low-fps'));
 assert.doesNotThrow(()=>readFaqLocation('https://robrun.win/faq/#%E0%A4%A'));
});
test('query URLs encode text, preserve embedding context and copy only clean production question links',()=>{
 const url=faqQueryUrl('http://127.0.0.1:4440/faq/?embed=dashboard#saved-data','<img onerror=alert(1)>','technical');assert.equal(url.origin,'http://127.0.0.1:4440');assert.equal(url.searchParams.get('embed'),'dashboard');assert.equal(url.searchParams.get('q'),'<img onerror=alert(1)>');assert.equal(url.hash,'#faq-answers');
 const cleared=faqQueryUrl(url.href,'','unknown');assert.equal(cleared.searchParams.has('q'),false);assert.equal(cleared.searchParams.has('topic'),false);
 assert.equal(faqLink('saved-data'),'https://robrun.win/faq/#saved-data');assert.throws(()=>faqLink('unknown'));
 assert.equal(readFaqLocation('https://robrun.win/faq/?q='+'x'.repeat(300)).query.length,240);
});
