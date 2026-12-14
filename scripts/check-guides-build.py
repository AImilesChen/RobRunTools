"""Check generated guide routes, source contracts, SEO and local link targets."""
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
DIST = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'dist'
data = json.loads((ROOT / 'src/data/guides.json').read_text(encoding='utf-8'))
catalog = json.loads((ROOT / 'src/data/guide-catalog.json').read_text(encoding='utf-8'))
slugs = {g['slug'] for g in data['articles']}
catalog_slugs = {g['slug'] for g in catalog['articles']}
assert len(slugs) == len(data['articles'])
assert len(catalog_slugs) == len(catalog['articles']) and slugs <= catalog_slugs
assert all(any(g['category'] == c['id'] for c in catalog['categories']) for g in catalog['articles'])


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links, self.assets, self.ids, self.h1, self.schemas = [], [], [], 0, []
        self.canonical, self.description, self.script = None, None, None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'h1':
            self.h1 += 1
        if tag == 'a' and a.get('href'):
            self.links.append(a['href'])
        if tag == 'img':
            assert 'alt' in a, 'Image missing alt attribute'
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

    def handle_data(self, text):
        if self.script is not None:
            self.script += text

    def handle_endtag(self, tag):
        if tag == 'script' and self.script is not None:
            self.schemas.append(json.loads(self.script))
            self.script = None


def file_for(path):
    f = DIST / unquote(path).lstrip('/')
    return f / 'index.html' if f.is_dir() else f


page_size = int(re.search(r'guidePageSize = (\d+)', (ROOT / 'src/lib/guides.ts').read_text(encoding='utf-8'))[1])
page_count = (len(catalog['articles']) + page_size - 1) // page_size
routes = ['/guides/'] + [f'/guides/page/{page}/' for page in range(2, page_count + 1)] + [g['href'] for g in catalog['articles']]
sitemap = (DIST / 'sitemap.xml').read_text(encoding='utf-8')
robots = (DIST / 'robots.txt').read_text(encoding='utf-8')
assert 'Disallow: /\n' not in robots
assert 'https://robrun.win/sitemap.xml' in robots
results, all_assets, all_links = [], set(), set()
for route in routes:
    html = file_for(route).read_text(encoding='utf-8')
    page = Page(html)
    assert page.h1 == 1, (route, page.h1)
    assert len(page.ids) == len(set(page.ids)), (route, 'Duplicate IDs')
    assert page.canonical == 'https://robrun.win' + route, route
    assert page.description and 40 <= len(page.description) <= 220, route
    assert '<loc>https://robrun.win' + route + '</loc>' in sitemap, route
    assert 'name="robots" content="noindex"' not in html, route
    assert any(s['@type'] == 'BreadcrumbList' for s in page.schemas), route
    guide = next((g for g in data['articles'] if g['href'] == route), None)
    if guide:
        assert all(s in data['sources'] for s in guide['sources'])
        assert all(s in slugs and s != guide['slug'] for s in guide['related'])
        section_count = len(guide['sections'])
        if guide['slug'] == 'expensive-safe-vs-portable-safe':
            assert 'identify' in page.ids and 'sale-prices' in page.ids
            assert all('/items/' + item + '/' in page.links for item in ('cargo_safe', 'cargo_safe_legendary'))
            section_count += 1  # The two identification cards are in the hero.
        assert section_count >= 4 and len(guide['faq']) >= 3
        schema = next(s for s in page.schemas if s['@type'] == 'Article')
        for image in schema['image']:
            asset = urlsplit(image).path
            assert file_for(asset).is_file(), (route, 'Structured image missing', asset)
            all_assets.add(asset)
        assert schema['dateModified'] == guide['reviewedAt']
        assert 'property="og:type" content="article"' in html
        if guide.get('existing'):
            assert 'datePublished' not in schema
        for section in guide['sections']:
            assert section['id'] in page.ids
        words = len(re.sub('<[^>]+>', ' ', ' '.join(s['body'] for s in guide['sections'])).split())
        assert words >= 100, (route, words)
    elif route == '/guides/how-to-heal/':
        entry = next(g for g in catalog['articles'] if g['href'] == route)
        schema = next(s for s in page.schemas if s['@type'] == 'Article')
        assert schema['dateModified'] == entry['reviewedAt']
        assert all(file_for(urlsplit(image).path).is_file() for image in schema['image'])
        sections = {'use', 'compare', 'find', 'unlock', 'cabinet', 'kits', 'regen', 'faq'}
        assert sections | {'slider', 'hp', 'suggest', 'explain'} <= set(page.ids)
        assert all('#' + section in page.links for section in sections)
        assert html.count('class="shot"') == 6 and html.count('class="medbody"') == 5
        assert len({url for url in page.links if url.startswith('/tools/inventory/?')}) == 3
        assert len({url for url in page.links if url.startswith('/map/#place=') and 'types=s-medicine' in url}) == 3
        for item in ('painkiller_1', 'painkiller_2', 'afak_1', 'injector_1', 'injector_2'):
            assert '/research/?unlock=' + item in page.links, item
        for parent in ('/guides/', '/guides/beginner-guide/', '/guides/first-base/', '/guides/gear-and-bags/',
                       '/items/painkiller_1/', '/items/afak_1/', '/items/injector_1/',
                       '/items/pharma_pack_1/', '/items/first_aid_cabinet_1/', '/items/builder_first_aid_cabinet/'):
            assert any(urlsplit(link).path == route for link in Page(file_for(parent).read_text(encoding='utf-8')).links), parent
    elif route == '/guides/usb-hacking-tool/':
        assert any(s['@type'] == 'Article' for s in page.schemas)
        assert {'versions', 'get', 'run', 'locations', 'trade', 'faq'} <= set(page.ids)
        assert {'/items/usb_1_cumulative/', '/items/usb_1_full/',
                '/research/?unlock=usb_1_cumulative', '/barter/?want=drill_1#exchange',
                '/tools/sale-calculator/?add=usb_1_full&qty=1#tool-workspace'} <= set(page.links)
        assert all('/tool-art/' + name + '.webp' in page.assets for name in
                   ['usb_1_full', 'usb_1_cumulative', 'action_camera_2_full',
                    'vip_key_1', 'vip_key_3', 'vip_key_4', 'vip_key_6'] +
                   [f'room_key_{i}' for i in range(1, 14)])
        points = json.loads((ROOT / 'src/data/map-points.json').read_text(encoding='utf-8'))
        places = json.loads((ROOT / 'src/data/map-places.json').read_text(encoding='utf-8'))
        assert html.count('class="row" data-area=') == sum(p['name'] == 'Computer · USB hack' for p in points)
        assert html.count('class="pin p') == sum('Computer · USB hack' in p['aliases'] for p in places)
        for parent in ('/guides/', '/items/usb_1_cumulative/', '/items/usb_1_full/'):
            assert route in Page(file_for(parent).read_text(encoding='utf-8')).links, parent
    elif route == '/guides/how-to-play-with-friends/':
        entry = next(g for g in catalog['articles'] if g['href'] == route)
        schema = next(s for s in page.schemas if s['@type'] == 'Article')
        assert schema['dateModified'] == entry['reviewedAt']
        assert all(file_for(urlsplit(image).path).is_file() for image in schema['image'])
        assert {'setup','state','invite','steam','uid','joined','change','city','size','fix','run','faq','related','fr-check'} <= set(page.ids)
        assert all('issue-' + str(i) in page.ids for i in range(10))
        assert {'/map/prison/#prison-exits', '/servers/#find-server', '/tools/inventory/', '/map/', '/guides/server-lifetime-and-wipe/'} <= set(page.links)
        for parent in ('/guides/', '/servers/', '/map/prison/', '/guides/beginner-guide/', '/guides/server-lifetime-and-wipe/', '/faq/'):
            assert any(urlsplit(link).path == route for link in Page(file_for(parent).read_text(encoding='utf-8')).links), parent
    elif route == '/guides/shipments/':
        entry = next(g for g in catalog['articles'] if g['href'] == route)
        schema = next(s for s in page.schemas if s['@type'] == 'Article')
        assert schema['dateModified'] == entry['reviewedAt']
        assert all(file_for(urlsplit(image).path).is_file() for image in schema['image'])
        assert {'first','how','budget','routes','solo','van','base','cost','later','locked','planner','faq','related'} <= set(page.ids)
        assert all('/research/?route=' + key in page.links for key in ('solo','van','bench','table'))
        assert all('/research/?unlock=' + key in page.links for key in ('backpack_2','plot_sale_1','longhorn_van','collection_table','cargo_exchange_workbench_1'))
        assert all(v in html for v in ('$251,200','$190,000','$170,000','48 → 54 item cells'))
        for parent in ('/guides/', '/research/', '/guides/first-vehicle/', '/guides/collection-table/', '/guides/first-base/'):
            assert any(urlsplit(link).path == route for link in Page(file_for(parent).read_text(encoding='utf-8')).links), parent
    elif route == '/guides/first-vehicle/':
        entry = next(g for g in catalog['articles'] if g['href'] == route)
        schema = next(s for s in page.schemas if s['@type'] == 'Article')
        assert schema['dateModified'] == entry['reviewedAt']
        assert all(file_for(urlsplit(image).path).is_file() for image in schema['image'])
        assert {'compare','rent','buy','budget','upgrades','troubleshooting','questions','sources'} <= set(page.ids)
        assert '/map/#types=s-parking&tab=points' in page.links
        assert all(v in html for v in ('$230,000','$251,200','$250,000','$30,000 short','54 item cells','One Portable Safe'))
    elif route == '/guides/first-base/':
        entry = next(g for g in catalog['articles'] if g['href'] == route)
        schema = next(s for s in page.schemas if s['@type'] == 'Article')
        assert schema['dateModified'] == entry['reviewedAt']
        assert all(file_for(urlsplit(image).path).is_file() for image in schema['image'])
        assert {'plot', 'budget', 'install', 'materials', 'first-batch', 'questions', 'sources'} <= set(page.ids)
        assert {'/map/settlements/', '/map/motel/', '/research/?unlock=plot_sale_1', '/research/?unlock=cargo_exchange_workbench_1', '/production/?example=first-batch', '/tools/sale-calculator/?add=cargo_alcohol_grade_2&qty=1'} <= set(page.links)
        assert all(v in html for v in ('$150,000', '$40,000', '$190,000', 'Land Plot Title', '30 minutes'))
        for parent in ('/guides/', '/guides/beginner-guide/', '/base-building/'):
            assert route in Page(file_for(parent).read_text(encoding='utf-8')).links, parent
    for link in page.links + page.assets:
        u = urlsplit(link)
        if u.scheme or u.netloc:
            continue
        if not u.path.startswith('/') and u.path:
            raise AssertionError((route, 'Unexpected relative link', link))
        f = file_for(u.path or route)
        assert f.is_file(), (route, link)
        if u.fragment and f.suffix == '.html' and '=' not in u.fragment:
            target = Page(f.read_text(encoding='utf-8'))
            assert unquote(u.fragment) in target.ids, (route, link, 'Missing anchor')
        if link in page.assets:
            all_assets.add(u.path)
        else:
            all_links.add(u.path or route)
    results.append({'route': route, 'h1': page.h1, 'schema': [s['@type'] for s in page.schemas], 'images': html.count('<img'), 'bytes': len(html.encode())})
sale = file_for('/guides/where-to-sell-loot/').read_text(encoding='utf-8')
assert all(v in sale for v in ['$208,000', '+$104,000', '$312,000', 'reference-fence-downtown-south', 'plan2='])
assert sum(len(c['code'].split('/')) for c in data['codes']) == 22
assert 'E-0403 / E-0404' in file_for('/error-codes/').read_text(encoding='utf-8')
output = {'pages': results, 'articleCount': len(catalog['articles']), 'categoryCount': len(catalog['categories']), 'errorCodes': 22, 'assetUrls': sorted(all_assets), 'internalUrls': sorted(all_links), 'urls': sorted(set(routes) | all_assets | all_links)}
print(json.dumps(output, indent=2))
