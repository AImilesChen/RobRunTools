"""Verify crawlable rankings, exact pagination, original artwork and variant routes."""
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'
REPORT = ROOT / 'docs/rankings-implementation-2026-11-29/build-check.json'


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links, self.assets, self.ids, self.schemas = [], [], [], []
        self.h1 = self.rows = self.template = 0
        self.canonical = self.description = self.script = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'template':
            self.template += 1
        if self.template:
            return
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'h1':
            self.h1 += 1
        if tag == 'tr' and 'data-rank-row' in a:
            self.rows += 1
        if tag == 'a' and a.get('href'):
            self.links.append(a['href'])
        if tag == 'img':
            assert 'alt' in a
        if tag in ('img', 'script') and a.get('src', '').startswith('/'):
            self.assets.append(a['src'])
        if tag == 'link' and a.get('rel') == 'stylesheet':
            self.assets.append(a['href'])
        if tag == 'link' and a.get('rel') == 'canonical':
            self.canonical = a['href']
        if tag == 'meta' and a.get('name') == 'description':
            self.description = a['content']
        if tag == 'script' and a.get('type') == 'application/ld+json':
            self.script = ''

    def handle_data(self, value):
        if self.script is not None:
            self.script += value

    def handle_endtag(self, tag):
        if tag == 'template':
            self.template -= 1
        if tag == 'script' and self.script is not None:
            self.schemas.append(json.loads(self.script))
            self.script = None


def target(path):
    f = DIST / unquote(path).lstrip('/')
    return f / 'index.html' if f.is_dir() else f


routes = {}
for prefix, count in [('/rankings/', 246), ('/rankings/item-value/', 246),
                      ('/rankings/value-per-slot/', 246), ('/rankings/weapons/', 46)]:
    for page in range(1, (count + 24) // 25 + 1):
        route = prefix if page == 1 else prefix + f'page/{page}/'
        routes[route] = (page, min(25, count - (page - 1) * 25))
hub = target('/rankings/').read_text(encoding='utf-8')
items = json.loads(re.search(r'<script[^>]*id="ranking-data"[^>]*>(.*?)</script>', hub, re.S)[1])['items']
assert len(items) == len({i['id'] for i in items}) == 246
variants = [i for i in items if i['catalogId'] is None]
assert len(variants) == 12
for i in items:
    assert target(i['url']).is_file(), i['id']
    source = ROOT / 'assets/item-icons' / Path(i['art']).name
    if not source.is_file():
        source = ROOT / 'assets/tool-icons' / Path(i['art']).name
    assert target(i['art']).read_bytes() == source.read_bytes(), i['id']
sitemap = (DIST / 'sitemap.xml').read_text(encoding='utf-8')
assert 'Disallow: /\n' not in (DIST / 'robots.txt').read_text(encoding='utf-8')
results, links, assets = [], set(), set()
for route in list(routes) + [i['url'] for i in variants]:
    html = target(route).read_text(encoding='utf-8')
    p = Page(html)
    assert p.h1 == 1 and p.canonical == 'https://robrun.win' + route, route
    assert p.description and len(p.description) >= 40, route
    assert len(p.ids) == len(set(p.ids)), (route, 'duplicate IDs')
    assert '<loc>https://robrun.win' + route + '</loc>' in sitemap, route
    assert 'name="robots" content="noindex"' not in html, route
    if route in routes:
        page, expected = routes[route]
        assert p.rows == expected, (route, p.rows, expected)
        entries = next(s for s in p.schemas if s['@type'] == 'CollectionPage')['mainEntity']['itemListElement']
        assert len(entries) == expected and entries[0]['position'] == (page - 1) * 25 + 1, route
        assert any(s['@type'] == 'BreadcrumbList' for s in p.schemas), route
        assert all(section in p.ids for section in ['ranking-list', 'rank-plan', 'ranking-rules', 'rank-next-title', 'rank-faq-title', 'rank-source-title']), route
    else:
        i = next(i for i in variants if i['url'] == route)
        assert i['art'] in p.assets and 'Fence base' in html, route
        assert f'/tools/inventory/?add={i["id"]}&qty=1' in p.links, route
        assert f'/tools/sale-calculator/?add={i["id"]}&qty=1' in p.links, route
    for link in p.links + p.assets:
        u = urlsplit(link)
        if u.scheme or u.netloc:
            continue
        assert not u.path or u.path.startswith('/'), (route, link)
        f = target(u.path or route)
        assert f.is_file(), (route, link)
        if u.fragment and f.suffix == '.html' and '=' not in u.fragment:
            assert unquote(u.fragment) in Page(f.read_text(encoding='utf-8')).ids, (route, link)
        (assets if link in p.assets else links).add(u.path or route)
    results.append({'route': route, 'rows': p.rows})
REPORT.parent.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps({'rankingPages': len(routes), 'variantPages': len(variants), 'lootRecords': len(items),
                             'originalImages': len(items), 'links': len(links), 'assets': len(assets), 'results': results}, indent=2), encoding='utf-8')
print(f'PASS: {len(routes)} rankings + {len(variants)} variant pages; 246 original images, {len(links)} links, {len(assets)} assets; SSR, canonical, sitemap and schema contracts.')
