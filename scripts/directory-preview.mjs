import { readFile } from 'node:fs/promises';
import { lookup } from '../src/lib/server-api.mjs';
import { LIFETIME } from '../src/lib/server-timer.mjs';

export const localServerEnv = {
  SERVER_DIRECTORY: {
    async fetch(input) {
      const url=new URL(input), serverId=url.searchParams.get('id');
      const data=await readFile(new URL('../.cache/server-directory.json',import.meta.url),'utf8').catch(()=>null);
      const snapshot=data && JSON.parse(data);
      const history=snapshot?.history?.[serverId];
      if (url.pathname==='/history') return Response.json(history ?? {serverId,runs:[],levels:[]});
      if (url.pathname==='/resolve') {
        const ended=history?.runs.find(r=>r.lastSeen!=null || r.start+LIFETIME<=Date.now());
        if (ended) return Response.json({known:false,serverId,ended});
        return Response.json(await lookup(serverId,fetch));
      }
      if (!snapshot) return new Response(null,{status:503});
      delete snapshot.history;
      return Response.json(snapshot);
    }
  },
};
