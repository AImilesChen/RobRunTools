// Production menu art is independent of design-preview and indexing flags.
export const menuSections = [
  {id:'maps',href:'/map',label:'Maps',tag:'Explore the city',detail:'Find buildings, inspect points and switch between 2D and 3D maps.',fit:'contain',position:'50% 50%',tone:'cyan'},
  {id:'items',href:'/items',label:'Items',tag:'Know your loot',detail:'Search items, check reference prices and see what takes up space.',fit:'contain',position:'50% 50%',tone:'gold'},
  {id:'locations',href:'/locations',label:'Locations',tag:'Choose your next stop',detail:'Explore banks, shops and landmarks, with their recorded loot points.',position:'55% 36%',tone:'cyan'},
  {id:'tools',href:'/tools',label:'Tools',tag:'Plan your next run',detail:'Calculate a sale, compare weapons, value your loot and pack your bag.',position:'57% 32%',tone:'purple'},
  {id:'servers',href:'/servers',label:'Servers',tag:'Know your time',detail:'Find your State ID, estimate the next Federal Raid and save a timer.',position:'47% 30%',tone:'gold'},
  {id:'guides',href:'/guides',label:'Guides',tag:'Learn the next move',detail:'Start your first run, understand the game and find technical fixes.',position:'48% 34%',tone:'cyan'},
  {id:'weapons',href:'/weapons',label:'Weapon database',tag:'Choose your weapon',detail:'Check damage, fire rate and range, then compare weapons for your fight.',position:'42% 35%',tone:'coral'},
  {id:'rankings',href:'/rankings',label:'Item rankings',tag:'Find the valuable loot',detail:'Rank items by reference value, value per cell or your chosen category.',position:'59% 30%',tone:'gold'},
  {id:'favorites',href:'/favorites',label:'Saved items',tag:'Keep your gear close',detail:'Find your saved items and weapons, then use them in your next plan.',position:'36% 90%',mobilePosition:'36% 95%',tone:'purple'},
  {id:'dashboard',href:'/dashboard',label:'Dashboard',tag:'Your next run',detail:'Continue saved plans, check your State and return to your map notes.',position:'43% 30%',tone:'purple'},
  {id:'daily',href:'/daily',label:'Daily challenges',tag:'A new challenge every day',detail:'Identify today’s loot, test your game knowledge and keep your record.',position:'42% 30%',tone:'gold'},
  {id:'research',href:'/research',label:'Shipments',tag:'Plan your unlocks',detail:'Find research prerequisites and calculate how much cash your Shipments need.',position:'52% 45%',tone:'cyan'},
  {id:'faq',href:'/faq',label:'FAQ',tag:'Quick answers',detail:'Find help with loot, wipes, game errors and your saved Companion data.',position:'50% 75%',mobilePosition:'50% 75%',tone:'cyan'},
].map((section,index)=>({...section,number:String(index+1).padStart(2,'0'),image:`/menu-art/${section.id}.webp`,fit:section.fit||'cover'}));

export function menuSectionForPath(pathname) {
  const path=pathname.replace(/\/$/,'')||'/';
  return menuSections.find(section=>path===section.href||path.startsWith(section.href+'/'))||menuSections[0];
}
