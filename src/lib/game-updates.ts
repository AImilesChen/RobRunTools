export const steamNews = 'https://store.steampowered.com/news/app/4262460';
export const updatesReviewedOn = '2026-12-02';

type GameUpdate = {
  id: string;
  title: string;
  publishedAt: string;
  topic: string;
  build?: string;
  steamId: string;
  scene: 'chase' | 'base' | 'police';
  summary: string;
  related: { label: string; href: string }[];
};

export const gameUpdates: GameUpdate[] = [
  {
    id: '2026-12-01-matchmaking-and-servers',
    title: 'December 1 update: matchmaking and servers',
    publishedAt: '2026-12-01T14:11:00Z',
    topic: 'Regular update',
    steamId: '712293302073822080',
    scene: 'police',
    summary: 'Kefir announced restricted-entry servers and tightened Looty Bay matchmaking around state wipe age. The update also adds a rare red fuse, expands Streamer Mode and includes connection and localization fixes.',
    related: [{ label: 'Check your State', href: '/servers/' }, { label: 'Explore Looty Bay', href: '/map/' }],
  },
  {
    id: '2026-11-23-anti-cheat-and-servers',
    title: 'Anti-Cheat Measures and Servers',
    publishedAt: '2026-11-23T11:57:00Z',
    topic: 'Server announcement',
    steamId: '712292668328117294',
    scene: 'chase',
    summary: 'Kefir reported a new ban wave and outlined plans for restricted-entry servers with a separate matchmaking pool. The December 1 announcement gives the later rollout details.',
    related: [{ label: 'December 1 update', href: '/updates/#2026-12-01-matchmaking-and-servers' }, { label: 'Server reference', href: '/servers/' }],
  },
  {
    id: '2026-11-20-patch-notes',
    title: 'November 20 patch notes',
    publishedAt: '2026-11-20T14:59:00Z',
    topic: 'Patch notes',
    steamId: '712292668328116976',
    scene: 'base',
    summary: 'The patch shows online friends in the in-game server list and checks police vacancies before players choose equipment. Kefir also reported network improvements, updated customization and adjusted when settlement owner names are visible.',
    related: [{ label: 'Check server estimates', href: '/servers/' }, { label: 'Game roles guide', href: '/guides/roles-and-controls/' }],
  },
];

export const updateHref = (update: GameUpdate) => '/updates/#' + update.id;
export const officialUpdateHref = (update: GameUpdate) => steamNews + '/view/' + update.steamId;
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
export const updateDate = (update: GameUpdate) => dateFormat.format(new Date(update.publishedAt));
