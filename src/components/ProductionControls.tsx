import {useState,type ReactNode} from 'react';
export const money=(value:number|null)=>value===null?'Unknown':'$'+Math.round(value).toLocaleString('en-US');
export const time=(minutes:number|null)=>minutes===null?'Enter observed cycle':minutes%60===0?minutes/60+' h':Number(minutes.toFixed(1))+' min';
const art=(id:string)=>id.startsWith('/')?id:'/tool-art/'+id+'.webp';
export const reactorArt='/research-art/chemical-reactor.webp';
export const source='/sources/#game-data';
export function Pic({id}:{id:string}){return <img src={art(id)} width="128" height="96" alt="" decoding="async"/>}
export function Panel({title,cls='',children}:{title:string;cls?:string;children:ReactNode}){
 return <section className={'pr-panel '+cls}><h2>{title}</h2>{children}</section>;
}
export function Tile({id,title}:{id:string;title:string}){return <figure><Pic id={id}/><figcaption>{title}</figcaption></figure>}
export function Row({name,children}:{name:string;children:ReactNode}){return <div className="pr-row"><span>{name}</span><strong>{children}</strong></div>}
export function Amount({name,value,onChange,min=0,max=9999,optional=false,stepper=false}:{name:string;value:number|null;onChange:(v:number|null)=>void;min?:number;max?:number;optional?:boolean;stepper?:boolean}){
 const [editing,setEditing]=useState<string|null>(null);
 const parse=(s:string)=>/^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)>=min&&Number(s)<=max;
 return <span className={'pr-amount'+(stepper?' stepper':'')}>
 {stepper&&<button aria-label={'Decrease '+name} disabled={(value??min)<=min} onClick={()=>onChange(Math.max(min,(value??min)-1))}>−</button>}
 <input aria-label={name} type="number" aria-invalid={editing!==null && !(optional&&editing==='') && !parse(editing)} min={min} max={max} step="1" inputMode="numeric" placeholder="Unknown" value={editing??value??''}
 onChange={e=>{const s=e.target.value;setEditing(s);if(parse(s))onChange(Number(s));else if(!s&&optional)onChange(null)}}
 onBlur={()=>setEditing(null)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
 {stepper&&<button aria-label={'Increase '+name} disabled={(value??min)>=max} onClick={()=>onChange(Math.min(max,(value??min)+1))}>+</button>}
 {editing!==null && !(optional&&editing==='') && !parse(editing) && <small role="status" className="pr-error">Enter a whole number from {min} to {max}.</small>}</span>;
}
