import {faqCategories,faqCategoryById,faqQuestions,faqById} from './faq-content.mjs';

export const normalizeFaq=text=>String(text??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\be[\s-]?(\d{4})\b/g,'e$1').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stop=new Set('how do does i the is a an to can what when where why my me in of for and or at with are it this not will should'.split(' '));
const equivalent={selling:'sell',sells:'sell',sold:'sell',sale:'sell',sales:'sell',buying:'buy',bought:'buy',buys:'buy',buyer:'buy',buyers:'buy',weapons:'weapon',guns:'weapon',gun:'weapon',wipes:'wipe',reset:'wipe',resetting:'wipe',feds:'federal',saved:'save',saving:'save',favorites:'favorite',favourites:'favorite',favourite:'favorite',bookmarks:'favorite',bookmark:'favorite',friends:'friend',crashes:'crash',stuttering:'stutter',laggy:'lag',plans:'plan',records:'record',timers:'timer',states:'state',servers:'server',prices:'price',values:'value',errors:'error'};
const tokensFor=value=>normalizeFaq(value).split(/\s+/).filter(token=>token&&!stop.has(token)).map(token=>equivalent[token]||token);
const searchable=faqQuestions.map(row=>({...row,titleKey:normalizeFaq(row.question),terms:tokensFor([row.question,row.answer,faqCategoryById.get(row.category).name,...row.aliases].join(' ')).join(' ')}));
export function searchFaq(query='',topic='all'){
 const value=normalizeFaq(String(query).slice(0,240)),tokens=tokensFor(value),category=faqCategoryById.has(topic)?topic:'all';
 const matching=searchable.filter(row=>tokens.every(token=>row.terms.includes(token)));
 const counts=Object.fromEntries(faqCategories.map(row=>[row.id,matching.filter(item=>item.category===row.id).length]));
 const results=matching.filter(row=>category==='all'||row.category===category).sort((a,b)=>Number(b.titleKey===value)-Number(a.titleKey===value)||Number(b.titleKey.startsWith(value))-Number(a.titleKey.startsWith(value)));
 return {query:String(query).slice(0,240),topic:category,results,ids:results.map(row=>row.id),counts,total:results.length,allMatches:matching.length};
}
export function readFaqLocation(href){
 const url=new URL(href,'https://robrun.win');let target='';try{target=decodeURIComponent(url.hash.slice(1));}catch{}
 const query=(url.searchParams.get('q')||'').slice(0,240),topic=faqCategoryById.has(url.searchParams.get('topic'))?url.searchParams.get('topic'):'all';
 const state=searchFaq(query,topic),question=faqById.get(target);
 // Question deep links open the full FAQ rather than inheriting a stale query or topic.
 return question?{...searchFaq('','all'),target}: {...state,target:null};
}
export function faqLink(id){if(!faqById.has(id))throw Error('This FAQ question is unavailable.');return 'https://robrun.win/faq/#'+encodeURIComponent(id);}
export function faqQueryUrl(href,query,topic='all'){
 const url=new URL(href);const value=String(query).trim().slice(0,240);
 if(value)url.searchParams.set('q',value);else url.searchParams.delete('q');
 if(faqCategoryById.has(topic))url.searchParams.set('topic',topic);else url.searchParams.delete('topic');
 url.hash='faq-answers';return url;
}
