// The catalog has two equivalent public records for each matching reactor tier.
export const itemRouteAliases = Object.freeze({
  table_cargo_production_workbench_1: 'item_cargo_production_workbench_1',
  table_cargo_production_workbench_2: 'item_cargo_production_workbench_2',
  table_cargo_production_workbench_3: 'item_cargo_production_workbench_3',
});

export const canonicalItemId = id => Object.hasOwn(itemRouteAliases, id) ? itemRouteAliases[id] : id;
