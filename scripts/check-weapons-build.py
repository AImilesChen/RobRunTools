"""Check the built weapon directory, pagination, game art and shared detail data."""
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links, self.assets, self.ids, self.schemas = [], [], [], []
        self.h1, self.visible_cards = 0, 0
        self.canonical = self.description = self.script = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'h1':
            self.h1 += 1
        if 'data-weapon-card' in a and 'hidden' not in a:
            self.visible_cards += 1
        if tag == 'a' and a.get('href'):
            self.links.append(a['href'])
        if tag == 'img':
            assert 'alt' in a, 'Image missing alt'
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
        if tag == 'script' and self.script is not None:
            self.schemas.append(json.loads(self.script))
            self.script = None


def target(path):
    f = DIST / unquote(path).lstrip('/')
    return f / 'index.html' if f.is_dir() else f


routes = ['/weapons/'] + [f'/weapons/page/{p}/' for p in range(2, 5)]
hub = target(routes[0]).read_text(encoding='utf-8')
weapons = json.loads(re.search(r'<script[^>]+id="weapon-catalog-data"[^>]*>(.*?)</script>', hub, re.S)[1])
assert len(weapons) == len({w['id'] for w in weapons}) == 46
sitemap = (DIST / 'sitemap.xml').read_text(encoding='utf-8')
assert 'Disallow: /\n' not in (DIST / 'robots.txt').read_text(encoding='utf-8')
links, assets, results = set(), set(), []
for route in routes + [w['url'] for w in weapons]:
    html = target(route).read_text(encoding='utf-8')
    p = Page(html)
    assert p.h1 == 1, (route, 'H1')
    assert len(p.ids) == len(set(p.ids)), (route, 'duplicate IDs')
    assert p.canonical == 'https://robrun.win' + route, route
    assert p.description and len(p.description) >= 40, route
    assert '<loc>https://robrun.win' + route + '</loc>' in sitemap, route
    assert 'name="robots" content="noindex"' not in html, route
    if route in routes:
        n = routes.index(route)
        assert p.visible_cards == [12, 12, 12, 10][n], (route, p.visible_cards)
        schema = next(s for s in p.schemas if s['@type'] == 'CollectionPage')
        entries = schema['mainEntity']['itemListElement']
        assert len(entries) == p.visible_cards
        assert entries[0]['position'] == n * 12 + 1
        assert any(s['@type'] == 'BreadcrumbList' for s in p.schemas)
    else:
        w = next(w for w in weapons if w['url'] == route)
        assert 'weapon-stat-heading' in p.ids
        assert f'/tools/inventory/?add={w["id"]}&qty=1' in p.links
        assert f'/tools/loot-calculator/?add={w["id"]}&qty=1' in p.links
        assert w['art'] in p.assets, (route, 'original art')
        assert 'Black Market buy' in html and 'Fence base' in html
        if w['reloadLowerBound']:
            assert 'not a complete refill' in html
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
    results.append({'route': route, 'visibleCards': p.visible_cards, 'images': html.count('<img')})
for w in weapons:
    assert target(w['art']).is_file(), w['id']
    assert (ROOT / 'assets/item-icons' / Path(w['art']).name).read_bytes() == target(w['art']).read_bytes(), w['id']
report = {'pages': len(results), 'links': len(links), 'assets': len(assets), 'originalWeaponImages': len(weapons), 'results': results}
(ROOT / 'docs/weapons-implementation-2026-11-29/build-check.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(f'PASS: {len(results)} pages, {len(links)} links, {len(assets)} assets, 46 original weapon images; canonical, sitemap, pagination and detail contracts.')
