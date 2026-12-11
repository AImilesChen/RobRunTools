import { defineConfig } from 'astro/config';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import react from '@astrojs/react';
import searchFiles from './scripts/astro-search-files.mjs';
import { siteUrl } from './src/lib/site-release.mjs';
import { homeGameplayEnabled } from './src/lib/home-game-media.mjs';
import serverApiPlugin from './scripts/server-api-plugin.mjs';
import { itemRouteAliases } from './src/lib/item-route-aliases.mjs';

const gameplayAssets = {
  name: 'robrun-gameplay-assets',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const assetSets = [
        { directory: 'home-gameplay', output: 'gameplay-home' },
        { directory: 'item-icons', output: 'catalog-art' },
      ];
      await Promise.all(assetSets.map(async ({ directory, output }) => {
        const source = new URL('./assets/' + directory + '/', import.meta.url);
        const manifest = JSON.parse(await readFile(new URL('sources.json', source), 'utf8'));
        const target = new URL(output + '/', dir);
        await mkdir(target, { recursive: true });
        const files = new Set(Object.values(manifest).map(asset => asset.file));
        await Promise.all([...files].map(file => copyFile(new URL(file, source), new URL(file, target))));
      }));
    },
  },
};

const toolAssets={name:'robrun-tool-assets',hooks:{'astro:build:done':async({dir})=>{
 const target=new URL('tool-art/',dir);await mkdir(target,{recursive:true});
 for(const directory of ['item-icons','tool-icons']){
  const source=new URL('./assets/'+directory+'/',import.meta.url),manifest=JSON.parse(await readFile(new URL('sources.json',source),'utf8'));
  await Promise.all([...new Set(Object.values(manifest).map(asset=>asset.file))].map(file=>copyFile(new URL(file,source),new URL(file,target))));
 }
 await copyFile(new URL('./assets/home-gameplay/mission-equipment.webp',import.meta.url),new URL('equipment-scene.webp',target));
 await copyFile(new URL('./assets/home-gameplay/mission-sale.webp',import.meta.url),new URL('sale-scene.webp',target));
}}};

export default defineConfig({
  devToolbar: { enabled: false },
  vite: { plugins: [serverApiPlugin()] },
  integrations: [react(), searchFiles(), toolAssets, ...(homeGameplayEnabled ? [gameplayAssets] : [])],
  redirects: {
    '/map/looty-bay': '/map/',
    '/tools/shipment-planner': '/research/',
    ...Object.fromEntries(Object.entries(itemRouteAliases).map(([alias, item]) => [
      `/items/${alias}`, { status: 301, destination: `/items/${item}/` },
    ])),
  },
  site: siteUrl,
});
