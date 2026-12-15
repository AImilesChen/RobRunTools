import { localServerEnv } from './directory-preview.mjs';
// Preview the static production build with the same read-only API used by Pages Functions.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { handleServerApi } from '../src/lib/server-api.mjs';
const directory=resolve('dist'),port=Number(process.argv[2] || process.env.PORT || 4422);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon','.mp4':'video/mp4','.woff2':'font/woff2','.xml':'application/xml','.txt':'text/plain; charset=utf-8'};
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:'+port);
  if(url.pathname.startsWith('/api/servers/')){
   const r=await handleServerApi(new Request(url,{method:req.method}), {env: localServerEnv});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
  }
  let file=resolve(directory,'.'+decodeURIComponent(url.pathname));
  if(file!==directory&&!file.startsWith(directory+sep)){res.writeHead(403);res.end();return;}
  const info=await stat(file);
  if(info.isDirectory()){
   if(!url.pathname.endsWith('/')){res.writeHead(301,{Location:url.pathname+'/'+url.search});res.end();return;}
   file=resolve(file,'index.html');
  }
  const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
 }catch{res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Production build + server API: http://127.0.0.1:'+port+'/servers/'));
