import snapshot from '../data/shipments.json';
import { catalogItemArt, catalogItems } from './catalog-items';
import { toolItems } from './tool-data';
import { createShipmentModel } from './shipment-model.mjs';

export interface ShipmentNode {
  id: string;
  name: string;
  branch: string;
  cost: number | null;
  tier: number;
  years: number;
  prerequisites: string[];
  rarity?: string;
  art: string | null;
  href: string | null;
}

const byCatalog = new Map(catalogItems.map(item => [item.id, item]));
const byTool = new Map(toolItems.map(item => [item.id, item]));
const seenNames = new Map<string, number>();
for (const item of snapshot.nodes) {
  const key = item.branch + ':' + item.name;
  seenNames.set(key, (seenNames.get(key) ?? 0) + 1);
}

// The featured path uses the five illustrations from the approved planner design.
const pathArt = new Map([
  ['meth_lab_1', 'chemical-laboratory'],
  ['cargo_workbench_lab_table_1', 'lab-table'],
  ['cargo_open_workbench_upgrade_additional_slot_2', 'laboratory-scales'],
  ['cargo_production_workbench_1', 'chemical-reactor'],
  ['cargo_production_workbench_upgrade_engine_1', 'industrial-engine'],
]);

export const shipmentNodes: ShipmentNode[] = snapshot.nodes.map(item => {
  const illustration = pathArt.get(item.id);
  const tool = item.toolId ? byTool.get(item.toolId) : undefined;
  const catalog = byCatalog.get(item.catalogId ?? tool?.id ?? item.id);
  const sameName = (seenNames.get(item.branch + ':' + item.name) ?? 0) > 1;
  const suffix = item.rarity && sameName ? ' · ' + item.rarity : '';
  return {
    id: item.id, name: item.name + suffix, branch: item.branch, cost: item.cost,
    tier: item.tier, years: item.years, prerequisites: item.prerequisites, rarity: item.rarity,
    art: illustration ? '/research-art/' + illustration + '.webp' : tool?.art || (catalog && catalogItemArt(catalog, true)?.src) || null,
    href: catalog ? '/items/' + encodeURIComponent(catalog.slug) + '/' : item.referenceUrl ?? null,
  };
});

export const shipmentSnapshot = { reviewedOn: snapshot.reviewedOn, branches: snapshot.branches, sources: snapshot.sources, excluded: snapshot.excluded };
export const shipmentTree = createShipmentModel(shipmentNodes);
