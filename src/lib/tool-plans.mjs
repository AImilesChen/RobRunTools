export const toolPaths = {loot:'/tools/loot-calculator/',sale:'/tools/sale-calculator/',weapons:'/tools/weapon-compare/'};
export const planKey = kind => 'rr_tool_plan_v1_' + kind;
export function validatePlan(raw, kind, knownIds) {
  if (!toolPaths[kind] || !raw || raw.version !== 1 || raw.kind !== kind || !Array.isArray(raw.entries)) throw new Error('This plan is not compatible with this tool.');
  const max=kind==='weapons'?4:24;
  if (!raw.entries.length || raw.entries.length>max) throw new Error(`Choose between 1 and ${max} entries.`);
  const seen=new Set();
  const entries=raw.entries.map(row=>{
    if (!row || typeof row.id!=='string' || !knownIds.has(row.id) || seen.has(row.id)) throw new Error('The plan contains an unknown or repeated item.');
    if (!Number.isSafeInteger(row.qty) || row.qty<1 || row.qty>1000000 || (kind==='weapons'&&row.qty!==1)) throw new Error('Plan quantities must be whole numbers from 1 to 1,000,000.');
    seen.add(row.id);return {id:row.id,qty:row.qty};
  });
  const adjustment=kind==='sale'?raw.adjustment:0;
  if (kind==='sale'&&(!Number.isFinite(adjustment)||adjustment<0||adjustment>10000)) throw new Error('The manual adjustment must be from 0 to 10,000%.');
  return {version:1,kind,entries,adjustment};
}
export function parsePlan(text,kind,knownIds){
  if(typeof text!=='string'||text.length>12000)throw new Error('The plan is too large or invalid.');
  try{return validatePlan(JSON.parse(text),kind,knownIds);}catch(e){throw new Error(e instanceof SyntaxError?'The shared plan could not be read.':e.message);}
}
export function planUrl(plan){return toolPaths[plan.kind]+'?plan='+encodeURIComponent(JSON.stringify(plan));}
