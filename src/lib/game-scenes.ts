import chase from '../../assets/game-scenes/steam-5.jpg';
import casino from '../../assets/game-scenes/steam-6.jpg';
import blackMarket from '../../assets/game-scenes/steam-7.jpg';
import world from '../../assets/game-scenes/steam-9.jpg';
import garage from '../../assets/game-scenes/garage.webp';
import base from '../../assets/game-scenes/base-planning.webp';
import cashRoom from '../../assets/game-scenes/cash-room.webp';
import desert from '../../assets/game-scenes/desert.webp';
import help from '../../assets/game-scenes/npc-help.webp';
import crew from '../../assets/game-scenes/crew-planning.webp';
import research from '../../assets/game-scenes/research-tree.webp';
import police from '../../assets/home-gameplay/crew.webp';
import loot from '../../assets/home-gameplay/role-robbers.webp';
import prison from '../../assets/home-gameplay/beginner.webp';
import motel from '../../assets/home-gameplay/mission-start.webp';
import bank from '../../assets/locations/bank.jpg';
import server from '../../assets/servers/main-menu.jpg';

// A scene is selected by subject, not at random. Reuse is explicit and traceable.
export const gameScenes={
  chase:{image:chase,alt:'ROB RUN car chase through Looty Bay',topic:'escape',fit:'contain',position:'50% 50%'},
  casino:{image:casino,alt:'ROB RUN players inside a casino',topic:'city',fit:'contain',position:'50% 45%'},
  blackMarket:{image:blackMarket,alt:'ROB RUN Black Market, bag and equipped gear interface',topic:'equipment',fit:'contain',position:'50% 50%'},
  garage:{image:garage,alt:'ROB RUN players with packed bags in a garage beside a buyer',topic:'selling',fit:'contain',position:'50% 50%'},
  base:{image:base,alt:'ROB RUN character at a plot planning table outside a house',topic:'planning',fit:'contain',position:'50% 50%'},
  cashRoom:{image:cashRoom,alt:'ROB RUN base interior with stacks of cash',topic:'money',fit:'contain',position:'50% 50%'},
  desert:{image:desert,alt:'ROB RUN desert buildings and wind turbines',topic:'exploration',fit:'contain',position:'50% 50%'},
  help:{image:help,alt:'ROB RUN character at a house patio',topic:'help',fit:'cover',position:'50% 66%'},
  crew:{image:crew,alt:'ROB RUN character preparing equipment outside a house',topic:'preparation',fit:'cover',position:'50% 65%'},
  research:{image:research,alt:'ROB RUN research and equipment unlock interface',topic:'unlocks',fit:'contain',position:'50% 50%'},
  world:{image:world,alt:'ROB RUN world map showing districts and Looty Bay',topic:'navigation',fit:'contain',position:'50% 50%'},
  police:{image:police,alt:'ROB RUN police and players on a city street',topic:'roles',fit:'contain',position:'50% 50%'},
  loot:{image:loot,alt:'ROB RUN players collecting valuables in a jewelry store',topic:'loot',fit:'contain',position:'50% 50%'},
  prison:{image:prison,alt:'ROB RUN prison introduction with inmates and cells',topic:'arrest',fit:'contain',position:'50% 50%'},
  motel:{image:motel,alt:'ROB RUN motel gameplay',topic:'introduction',fit:'contain',position:'50% 50%'},
  bank:{image:bank,alt:'ROB RUN bank vault interior',topic:'banking',fit:'contain',position:'50% 50%'},
  server:{image:server,alt:'ROB RUN main menu with Server Lifetime highlighted by the source',topic:'server-time',fit:'contain',position:'50% 50%'},
} as const;
export type GameSceneName=keyof typeof gameScenes;

export const sceneUsage={
  homeHero:'chase',guidesHero:'desert',favoritesHero:'blackMarket',dashboardHero:'base',faqHero:'help',
  favoritesSteps:['research','cashRoom','garage'],dashboardFirstPlan:'garage',
} as const;
