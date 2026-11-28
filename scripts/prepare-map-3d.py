"""Prepare versioned numeric geometry assets and stable map-place links.

Uses previously retrieved public game-reference samples, not source viewer code.
Run manually when updating a geometry snapshot; outputs are committed for builds.
"""
import gzip
import hashlib
import json
import shutil
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RESEARCH = ROOT / 'docs/3d-resource-acquisition-2026-11-28'
OUT = ROOT / 'public/maps/3d'
OUT.mkdir(parents=True, exist_ok=True)
read = lambda path: json.loads(path.read_text(encoding='utf8'))
places = {p['id']: p for p in read(ROOT / 'src/data/map-places.json')}
previous = read(ROOT / 'src/data/map-3d.json') if (ROOT / 'src/data/map-3d.json').exists() else {}
def previous_metadata(map_id):
    return read(ROOT / 'public' / previous[map_id]['metadata'].lstrip('/'))
if (RESEARCH / 'jp-city-view-data.json').exists():
    buildings = {b['slug']: b for b in read(RESEARCH / 'jp-city-view-data.json')['buildings']}
else:
    # A checkout can reproduce current assets from the committed numeric snapshot.
    # Updating to a new upstream snapshot requires retrieving the recorded source URLs.
    buildings = {ref['sourceSlug']:{'x':ref['x'],'z':ref['z'],'floor':ref['height'],
        'top':ref['top'],'fl':[{'y':y} for y in ref['levels']]}
        for ref in previous_metadata('looty-bay')['places'].values()}
# Named building matches independently cross-checked against existing map positions.
matches = {
    'grand-hotel':'grand-hotel', 'looty-bay-bank':'looty-bay-bank', 'art-gallery':'art-gallery',
    'police-station':'police-station', 'hotel-sunny-west':'reef-hotel', 'hotel-sunny-east':'seasons-hotel',
    'nightclub':'strip-club', 'cafe-pier':'ocean-breeze-cafe', 'gas-station':'gas-station',
    'jeweler-downtown':'jewelry-store-east', 'equipment-downtown':'equipment-store-east',
    'gun-shop-downtown':'gun-shop-east', 'jeweler-sunny':'jewelry-store-west',
    'equipment-sunny':'equipment-store-west', 'gun-shop-sunny':'gun-shop-west',
    'pharmacy-downtown':'pharmacy-east', 'electronics-downtown':'electronics-store-east',
    'liquor-downtown':'convenience-store-east', 'liquor-downtown-north':'convenience-store-bridge',
    'cafe-downtown':'rusty-burgers-cafe', 'liquor-sunny':'convenience-store-west',
    'pharmacy-sunny':'pharmacy-west', 'electronics-sunny':'electronics-store-west',
    'noble-mansion':'cottage-house5', 'elite-cottage':'cottage-house10',
    'loraine-house-ne':'cottage-house9', 'loraine-house-se':'cottage-house8', 'cottage':'cottage-house6',
}
sx, ox = np.polyfit([places[k]['u'] for k in matches], [buildings[v]['x'] for v in matches.values()], 1)
sz, oz = np.polyfit([places[k]['v'] for k in matches], [buildings[v]['z'] for v in matches.values()], 1)
residuals = [float(np.hypot(sx * places[k]['u'] + ox - buildings[v]['x'], sz * places[k]['v'] + oz - buildings[v]['z'])) for k, v in matches.items()]
assert max(residuals) < 12, 'City coordinates need a new alignment review'
definitions = {}
manifest = {'checkedAt':'2026-11-28', 'gameGeometryOwner':'Kefir / ROB RUN',
    'method':'Publicly accessible numeric game-reference snapshots; independent decoder, Three.js renderer and stable place-ID integration. No source viewer code copied.',
    'usage':'Source attribution records provenance, not a claim of an open-source geometry license.',
    'cityProjection':{'method':'Axis calibration from 28 named buildings; object markers projected onto terrain, not verified interior floors.', 'maxResidual':max(residuals)}, 'assets':[]}
for dataset, map_id, metadata_file, page, base in [
    ('city','looty-bay','jp-city-metadata.json','https://robrunwikijp.com/en/city/3d/','https://robrunwikijp.com/data/city3d'),
    ('settlement-a','settlements','jp-settlement-a-metadata.json','https://robrunwikijp.com/en/places/settlement-a/3d/','https://robrunwikijp.com/data/places3d/settlement-a')]:
    metadata = read(RESEARCH / metadata_file) if (RESEARCH / metadata_file).exists() else previous_metadata(map_id)
    packed_file = RESEARCH / f'samples/{dataset}.bin'
    packed = packed_file.read_bytes() if packed_file.exists() else (ROOT / 'public' / metadata['binary'].lstrip('/')).read_bytes()
    assert len(gzip.decompress(packed)) == metadata['bytes']
    digest = hashlib.sha256(packed).hexdigest()
    bin_name = f'{dataset}-{digest[:12]}.bin'
    (OUT / bin_name).write_bytes(packed)
    refs = {}
    if dataset == 'city':
        transform = {'xScale':float(sx),'xOffset':float(ox),'zScale':float(sz),'zOffset':float(oz)}
        for key, slug in matches.items():
            b = buildings[slug]
            refs[key] = {'x':b['x'],'z':b['z'],'height':b['floor'],'top':b['top'],
                'levels':[level['y'] for level in b['fl']], 'sourceSlug':slug}
    else:
        transform = {'xScale':1218,'xOffset':-609,'zScale':-1218,'zOffset':609}
        reference = read(ROOT / 'raw-data/settlement-reference.json')
        for p in reference['plots']:
            refs[f"settlement-plot-{p['number']}"] = {**p,'footprintRect':reference['footprintRect']}
    config = {**metadata,'sourcePage':page,'binary':'/maps/3d/'+bin_name,'packedBytes':len(packed),
        'binarySha256':digest,'transform':transform,'places':refs}
    encoded = (json.dumps(config,ensure_ascii=False,separators=(',',':'))+'\n').encode()
    meta_name = f'{dataset}-{hashlib.sha256(encoded).hexdigest()[:12]}.json'
    (OUT / meta_name).write_bytes(encoded)
    definitions[map_id] = {'metadata':'/maps/3d/'+meta_name,'bytes':len(packed),'source':page}
    manifest['assets'].append({'mapId':map_id,'metadata':meta_name,'geometry':bin_name,'sha256':digest,
        'packedBytes':len(packed),'decodedBytes':metadata['bytes'],'sourcePage':page,
        'metadataSource':base+'.json','geometrySource':base+'.bin','linkedPlaces':len(refs)})
regional_path = ROOT / 'raw-data/map-3d-regional-alignment.json'
if regional_path.exists():
    extra = ROOT / 'docs/map-3d-extra-sources-2026-11-28'
    manifest['regionalAlignment'] = []
    for region in read(regional_path)['maps']:
        dataset, map_id = region['dataset'], region['mapId']
        metadata = read(extra / f'{dataset}.json') if (extra / f'{dataset}.json').exists() else previous_metadata(map_id)
        packed = (extra / f'{dataset}.bin').read_bytes() if (extra / f'{dataset}.bin').exists() else (ROOT / 'public' / metadata['binary'].lstrip('/')).read_bytes()
        assert len(gzip.decompress(packed)) == metadata['bytes']
        digest = hashlib.sha256(packed).hexdigest()
        bin_name = f'{dataset}-{digest[:12]}.bin'; (OUT / bin_name).write_bytes(packed)
        refs = {match['placeId']:{'x':match['source']['x'],'z':match['source']['z']} for match in region['matches']}
        assert all(key in places and places[key]['mapId'] == map_id for key in refs)
        config = {**metadata,'sourcePage':region['source'],'binary':'/maps/3d/'+bin_name,'packedBytes':len(packed),'binarySha256':digest,
            'transform':region['transform'],'places':refs,'view':region['view'],'labelScale':region['labelScale'],
            'minDistance':region['minDistance'],'focusDistance':region['focusDistance'],'groundHeight':region.get('groundHeight',0)}
        encoded = (json.dumps(config,ensure_ascii=False,separators=(',',':'))+'\n').encode()
        meta_name = f'{dataset}-{hashlib.sha256(encoded).hexdigest()[:12]}.json'; (OUT / meta_name).write_bytes(encoded)
        definitions[map_id] = {'metadata':'/maps/3d/'+meta_name,'bytes':len(packed),'source':region['source']}
        manifest['assets'].append({'mapId':map_id,'metadata':meta_name,'geometry':bin_name,'sha256':digest,'packedBytes':len(packed),
            'decodedBytes':metadata['bytes'],'sourcePage':region['source'],'metadataSource':f'https://robrunwikijp.com/data/places3d/{dataset}.json',
            'geometrySource':f'https://robrunwikijp.com/data/places3d/{dataset}.bin','linkedPlaces':len(refs)})
        manifest['regionalAlignment'].append({'mapId':map_id,'method':region['method'],
            'maxResidual':max(match.get('residual',0) for match in region['matches']) if map_id != 'prison' else None})
(ROOT / 'src/data/map-3d.json').write_text(json.dumps(definitions,indent=2)+'\n',encoding='utf8')
(OUT / 'sources.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8')
shutil.copyfile(ROOT / 'node_modules/three/LICENSE', OUT / 'THREE-LICENSE.txt')
# Every cached asset path is versioned; regenerate the header list with the assets.
(ROOT / 'public/_headers').write_text(''.join(f"/maps/3d/{asset[key]}\n  Cache-Control: public, max-age=31536000, immutable\n"
    for asset in manifest['assets'] for key in ['geometry','metadata']),encoding='utf8')
print(json.dumps({'assets':manifest['assets'],'cityMaxResidual':max(residuals)}))
