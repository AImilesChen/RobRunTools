"""Create a new immutable daily pool. Never overwrite an already published version."""
import collections
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
target = root / 'src/lib/daily-pool-v1.mjs'
if target.exists():
    raise SystemExit('Pool v1 already exists. Keep published pools immutable; create a new version instead.')
data = json.loads((root / 'src/data/tool-game-data.json').read_text(encoding='utf-8'))
icons = {}
for directory in ['item-icons', 'tool-icons']:
    icons.update(json.loads((root / 'assets' / directory / 'sources.json').read_text(encoding='utf-8')))
categories = {'Sell': 'Valuables', 'Cash': 'Cash', 'AssaultRifle': 'Assault rifle', 'Smg': 'SMG', 'Shotgun': 'Shotgun', 'Handgun': 'Handgun', 'Consumable': 'Consumable', 'Armor': 'Body armour', 'Medicine': 'Medicine', 'Belt': 'Belt', 'Grenade': 'Grenade', 'Backpack': 'Bag', 'ArmorPlate': 'Armour plate', 'Lockpick': 'Lockpick', 'BoltCutter': 'Bolt cutter', 'PoliceRadio': 'Police radio', 'PoliceBadge': 'Police badge', 'Cumulative': 'Collectible'}
candidate = [i for i in data['items'] if i.get('available') is not False and i.get('channel') in ['goods', 'cash'] and i.get('sellBase') is not None and i.get('artId') in icons and i.get('category') in categories and i.get('rarity') and i.get('width') and i.get('height')]
names = collections.Counter(i['name'].casefold() for i in candidate)
items = [dict(id=i['id'], name=i['name'], category=categories[i['category']], rarity=i['rarity'], sellBase=i['sellBase'], width=i['width'], height=i['height'], stack=i['stack'], art='/tool-art/' + icons[i['artId']]['file']) for i in candidate if names[i['name'].casefold()] == 1]
items.sort(key=lambda i: i['id'])
text = '// Immutable loot-v1 snapshot. Do not reorder or edit published puzzles.\n// Source: tool-game-data.json and local game-art manifests; reviewed 2026-11-30.\nexport default ' + json.dumps(items, ensure_ascii=True, separators=(',', ':')) + ';\n'
target.write_text(text, encoding='utf-8')
print(f'Frozen loot-v1: {len(items)} distinct, illustrated, available items.')
