import test from 'node:test';
import assert from 'node:assert/strict';
import { findSearchGroups, prepareSearch } from '../src/lib/site-search.mjs';

const groups = prepareSearch([
  { label: 'Items', entries: [{ name: 'Large bag', detail: 'Fits in a trunk', keywords: 'Золотой', href: '/items/bag/' }] },
  { label: 'Tools', entries: [
    { name: 'Inventory & Trunk Planner', detail: 'Pack items', href: '/tools/inventory/', aliases: ['bag', 'inventory'] },
    { name: 'Vehicle Trunk Planner', detail: 'Pack items', href: '/tools/inventory/?mode=trunk', aliases: ['trunk', 'car trunk'] },
  ] },
]);

test('exact search aliases take priority over words that merely appear in descriptions', () => {
  for (const query of ['trunk', '  CAR   Trunk ', 'ｔｒｕｎｋ']) {
    assert.equal(findSearchGroups(groups, query, 2)[0].matches[0].href, '/tools/inventory/?mode=trunk');
    assert.equal(findSearchGroups(groups, query).find(group => group.label === 'Tools').matches[0].href, '/tools/inventory/?mode=trunk');
  }
  for (const query of ['bag', 'inventory']) {
    assert.equal(findSearchGroups(groups, query, 2)[0].matches[0].href, '/tools/inventory/');
  }
});

test('search retains group counts, matches aliases in other scripts and returns no matches for blank or unrelated input', () => {
  const [tools] = findSearchGroups(groups, 'pack items', 1);
  assert.equal(tools.count, 2);
  assert.equal(tools.matches.length, 1);
  assert.equal(findSearchGroups(groups, 'золотой')[0].label, 'Items');
  assert.deepEqual(findSearchGroups(groups, '  '), []);
  assert.deepEqual(findSearchGroups(groups, 'a missing item'), []);
});
