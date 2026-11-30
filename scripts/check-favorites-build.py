"""Check the favorites shell, legacy catalog mapping, local assets and private SEO."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import json, re
ROOT=Path(__file__).resolve().parent.parent
DIST=ROOT/'dist'
class Page(HTMLParser):
 def __init__(self,text):
  super().__init__();self.h1=0;self.ids=[];self.assets=[];self.links=[];self.meta={};self.feed(text)
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='h1':self.h1+=1
  if a.get('id'):self.ids.append(a['id'])
  if tag=='meta':self.meta[a.get('name')]=a.get('content')
  if tag=='img':assert 'alt' in a
  if tag in ['img','script'] and a.get('src','').startswith('/'):self.assets.append(a['src'])
  if tag=='link' and a.get('rel')=='stylesheet' and a.get('href','').startswith('/'):self.assets.append(a['href'])
  if tag=='a' and a.get('href','').startswith('/'):self.links.append(a['href'])
def target(url):
 f=DIST/unquote(urlsplit(url).path).lstrip('/');return f/'index.html' if f.is_dir() else f
h=target('/favorites/').read_text(encoding='utf-8');p=Page(h)
assert p.h1==1 and len(p.ids)==len(set(p.ids))
assert 'noindex' in p.meta['robots'] and p.meta.get('description')
assert 'https://robrun.win/favorites/' not in (DIST/'sitemap.xml').read_text(encoding='utf-8')
assert 'Disallow: /\n' not in (DIST/'robots.txt').read_text(encoding='utf-8')
for ref in p.assets+p.links:assert target(ref).is_file(),ref
for section in ['favs-title','favs-plan-title','favs-manage-title','favs-how-title','favs-faq-title']:assert section in p.ids
payload=re.search(r'<script[^>]*id="favorites-data"[^>]*>(.*?)</script>',h,re.S)[1];data=json.loads(payload);records=data['records']
assert len(records)==len({r['id'] for r in records})==575
local,external,missing=[],[],[]
for i in records:
 assert target(i['url']).is_file(),i['id']
 if not i['art']:missing.append(i['id']);continue
 if i['art'].startswith('https://'):external.append({'id':i['id'],'source':i['art']});continue
 assert i['art'].startswith('/') and target(i['art']).is_file(),i['art'];local.append(i['art'])
 if i['art'].startswith('/tool-art/'):
  sources=[ROOT/'assets'/d/Path(i['art']).name for d in ['item-icons','tool-icons']]
  src=next((s for s in sources if s.exists()),None)
  assert src and target(i['art']).read_bytes()==src.read_bytes(),i['id']
assert sum(bool(i['weaponId']) for i in records)==46
for id in ['gold_bar_1','ring_7','cb45_m1','rc556_m1','action_camera_3_full']:
 record=next(r for r in records if r['id']==id);assert record['art'].startswith('/tool-art/')
for route in ['/dashboard/','/items/gold_bar_1/','/items/action_camera_3_full/']:
 q=Page(target(route).read_text(encoding='utf-8'));assert q.h1==1
 for ref in q.assets+q.links:assert target(ref).is_file(),(route,ref)
report={'status':'passed','catalogRecords':len(records),'weaponRecords':46,'localGameImages':len(local),'existingExternalReferences':external,'recordsWithoutSourceArt':missing,'payloadBytes':len(payload.encode()),'pageAssets':len(p.assets),'pageLinks':len(p.links),'recordLinks':len(records),'seo':'noindex, excluded from sitemap; one H1, description, valid links'}
output=ROOT/'docs/favorites-implementation-2026-11-29/build-check.json';output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(report,indent=2),encoding='utf-8')
print(f"PASS: 575 records, 46 weapons, {len(local)} local game images, {len(external)} existing external art references, {len(missing)} reference records without source art; valid detail links and private SEO.")
