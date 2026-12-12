// Only allow curated goal IDs. The planner resolves their dependencies itself.
export const shipmentRoutes = [
  {slug:'solo', name:'Solo looting', goals:['backpack_2']},
  {slug:'van', name:'Van and basic Trunk Bags', goals:['car_inventory_1']},
  {slug:'bench', name:'First plot and Contraband Workbench', goals:['plot_sale_1','cargo_exchange_workbench_1']},
  {slug:'table', name:'First plot and Collection Table', goals:['plot_sale_1','collection_table']},
] as const;
