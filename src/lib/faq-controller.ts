import {faqQuestions,faqById,faqCategoryById} from './faq-content.mjs';
import {searchFaq,readFaqLocation,faqLink,faqQueryUrl} from './faq-model.mjs';

const root=document.querySelector<HTMLElement>('[data-faq-page]')!;
const get=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
const input=get<HTMLInputElement>('#faq-query'),form=get<HTMLFormElement>('[data-faq-search]'),status=get('[data-faq-result-status]'),heading=get('#faq-answer-title');
let state:ReturnType<typeof searchFaq>&{target?:string|null}=readFaqLocation(location.href),highlightTimer:ReturnType<typeof setTimeout>|undefined;
const rows=new Map(faqQuestions.map(q=>[q.id,get<HTMLElement>(`[data-faq-question="${q.id}"]`)]));
const topicLinks=[...root.querySelectorAll<HTMLAnchorElement>('[data-faq-topic]')];
function setUrl(url:URL,push=false){if(url.href===location.href)return;try{history[push?'pushState':'replaceState'](history.state,'',url);}catch{/* Filtering remains available if history changes are blocked. */}}
function render(){
 const matches=new Set(state.ids);let firstVisible:HTMLElement|null=null;
 for(const [id,row]of rows){row.hidden=!matches.has(id);if(!row.hidden&&!firstVisible)firstVisible=row;}
 root.querySelectorAll<HTMLElement>('[data-faq-group]').forEach(group=>{group.hidden=![...group.querySelectorAll<HTMLElement>('[data-faq-question]')].some(row=>!row.hidden);});
 root.querySelectorAll<HTMLElement>('[data-topic-count]').forEach(node=>{node.textContent=String(state.counts[node.dataset.topicCount!]);});
 topicLinks.forEach(link=>{const selected=link.dataset.faqTopic===state.topic;link.dataset.selected=String(selected);if(selected)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');});
 root.querySelectorAll<HTMLButtonElement>('[data-faq-clear]').forEach(button=>{button.hidden=!state.query.trim()&&state.topic==='all';});
 get('[data-faq-empty]').hidden=state.total!==0;
 const topic=state.topic==='all'?'':` in ${faqCategoryById.get(state.topic)!.name}`;
 status.textContent=state.query.trim()?`${state.total} ${state.total===1?'answer':'answers'} for “${state.query.trim()}”${topic}.`:state.topic==='all'?`Showing all ${faqQuestions.length} answers.`:`Showing ${state.total} answers${topic}.`;
 input.value=state.query;
 return firstVisible;
}
function focusAnswers(scroll=true){heading.focus({preventScroll:true});if(scroll)get('#faq-answers').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
function showQuestion(id:string,update=true){
 const row=rows.get(id);if(!row)return;
 if(row.hidden){state=searchFaq('','all');render();}
 if(update){const url=new URL(location.href);url.searchParams.delete('q');url.searchParams.delete('topic');url.hash=id;setUrl(url,true);state=searchFaq('','all');render();}
 root.querySelectorAll('.faq-highlight').forEach(node=>node.classList.remove('faq-highlight'));row.classList.add('faq-highlight');
 if(highlightTimer)clearTimeout(highlightTimer);highlightTimer=setTimeout(()=>row.classList.remove('faq-highlight'),2600);
 requestAnimationFrame(()=>{row.scrollIntoView({block:'start',behavior:'auto'});row.querySelector<HTMLElement>('h3')!.focus({preventScroll:true});});
}
function restore(){state=readFaqLocation(location.href);render();if(state.target){const url=new URL(location.href);if(!state.query){url.searchParams.delete('q');url.searchParams.delete('topic');setUrl(url);}showQuestion(state.target,false);}}
topicLinks.forEach(link=>link.addEventListener('click',event=>{
 if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();state=searchFaq(input.value,link.dataset.faqTopic!);setUrl(faqQueryUrl(location.href,state.query,state.topic),true);render();focusAnswers();
}));
root.querySelectorAll<HTMLButtonElement>('[data-faq-clear]').forEach(button=>button.addEventListener('click',()=>{state=searchFaq('','all');setUrl(faqQueryUrl(location.href,'','all'),true);render();input.focus({preventScroll:true});focusAnswers();}));
form.addEventListener('submit',event=>{event.preventDefault();state=searchFaq(input.value,state.topic);setUrl(faqQueryUrl(location.href,state.query,state.topic),true);render();focusAnswers();});
input.addEventListener('input',()=>{state=searchFaq(input.value,state.topic);setUrl(faqQueryUrl(location.href,state.query,state.topic));render();});
input.addEventListener('keydown',event=>{
 if(event.key==='ArrowDown'){const first=state.ids[0];if(first){event.preventDefault();rows.get(first)?.querySelector<HTMLElement>('h3')?.focus();}}
 if(event.key==='Escape'&&input.value){event.preventDefault();state=searchFaq('',state.topic);setUrl(faqQueryUrl(location.href,'',state.topic));render();}
});
// Existing hash links inside answers work even while their target topic is filtered out.
root.addEventListener('click',event=>{
 const anchor=(event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');if(!anchor||anchor.dataset.faqTopic)return;
 if((event as MouseEvent).button!==0||(event as MouseEvent).metaKey||(event as MouseEvent).ctrlKey||(event as MouseEvent).shiftKey||(event as MouseEvent).altKey)return;
 const id=anchor.getAttribute('href')!.slice(1);if(faqById.has(id)){event.preventDefault();showQuestion(id);}
});
const dialog=get<HTMLDialogElement>('[data-faq-copy-dialog]');let returnFocus:HTMLElement|null=null;
const close=()=>{dialog.close();if(returnFocus?.isConnected)returnFocus.focus();};
get('[data-close-copy]').addEventListener('click',close);dialog.addEventListener('cancel',()=>{if(returnFocus?.isConnected)returnFocus.focus();});
root.querySelectorAll<HTMLButtonElement>('[data-copy-faq]').forEach(button=>{
 button.hidden=false;button.addEventListener('click',async()=>{
  const link=faqLink(button.dataset.copyFaq!);
  try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(link);button.textContent='Link copied';setTimeout(()=>{button.textContent='Copy link';},2200);}
  catch{returnFocus=button;get<HTMLInputElement>('[data-copy-value]').value=link;if(!dialog.open)dialog.showModal();const field=get<HTMLInputElement>('[data-copy-value]');field.focus();field.select();}
 });
});
if('IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{
 if(state.topic!=='all'||state.query.trim())return;
 const visible=entries.filter(entry=>entry.isIntersecting);if(!visible.length)return;
 const id=(visible[0].target as HTMLElement).dataset.faqGroup;
 root.querySelectorAll<HTMLAnchorElement>('.faq-sidebar [data-faq-topic]').forEach(a=>{if(a.dataset.faqTopic===id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});
},{rootMargin:'-110px 0px -65% 0px',threshold:0});
 root.querySelectorAll<HTMLElement>('[data-faq-group]').forEach(group=>observer.observe(group));}
window.addEventListener('popstate',restore);window.addEventListener('hashchange',restore);window.addEventListener('pageshow',restore);restore();
