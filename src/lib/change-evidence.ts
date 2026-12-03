import {gameUpdates,officialUpdateHref} from './game-updates';
// Attribute a change only for the reviewed pair and exact catalog ID.
type Review = {from:string;to:string;id:string} & ({reason:'game';updateId:string}|{reason:'correction'});
const reviews:Review[]=[];
export const changeEvidence=Object.fromEntries(reviews.map(review=>{
  const update=review.reason==='game'?gameUpdates.find(u=>u.id===review.updateId):undefined;
  if(review.reason==='game'&&!update) throw Error('Missing official announcement for '+review.id);
  return [[review.from,review.to,review.id].join('/'),{reason:review.reason,url:update&&officialUpdateHref(update)}];
}));
