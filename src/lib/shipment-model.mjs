export function createShipmentModel(nodes) {
  const byId = new Map();
  for (const node of nodes) {
    if (!node.id || byId.has(node.id)) throw new Error('Duplicate or empty shipment ID: ' + node.id);
    if (node.cost !== null && (!Number.isSafeInteger(node.cost) || node.cost < 0)) throw new Error('Invalid research cost: ' + node.id);
    if (!Array.isArray(node.prerequisites) || new Set(node.prerequisites).size !== node.prerequisites.length) {
      throw new Error('Invalid prerequisites: ' + node.id);
    }
    byId.set(node.id, node);
  }
  const completed = new Set();
  const visiting = new Set();
  const ordered = [];
  function visit(id) {
    if (completed.has(id)) return;
    if (visiting.has(id)) throw new Error('Shipment prerequisite cycle: ' + id);
    const node = byId.get(id);
    if (!node) throw new Error('Missing shipment prerequisite: ' + id);
    visiting.add(id);
    node.prerequisites.forEach(visit);
    visiting.delete(id);
    completed.add(id);
    ordered.push(node);
  }
  for (const node of nodes) visit(node.id);
  return { byId, ordered };
}

export function shipmentClosure(goals, model) {
  const ids = new Set();
  function include(id) {
    if (ids.has(id) || !model.byId.has(id)) return;
    ids.add(id);
    model.byId.get(id).prerequisites.forEach(include);
  }
  goals.forEach(include);
  return ids;
}

export function shipmentPlan(selection, model) {
  const required = shipmentClosure(selection.goals, model);
  const unlocked = new Set(selection.unlocked);
  const pending = model.ordered.filter(node => required.has(node.id) && !unlocked.has(node.id));
  return {
    required,
    pending,
    done: model.ordered.filter(node => required.has(node.id) && unlocked.has(node.id)),
    knownCost: pending.reduce((sum, node) => sum + (node.cost ?? 0), 0),
    unknownCost: pending.filter(node => node.cost === null).length,
    tier: Math.max(0, ...pending.map(node => node.tier ?? 0)),
    years: Math.max(0, ...pending.map(node => node.years ?? 0)),
  };
}

export const shipmentStorageKey = 'rr_shipments_v1';
export const emptyShipmentSelection = () => ({ goals: [], unlocked: [] });

export function readShipmentPlan(raw, model) {
  if (raw === null) return { version: 1, draft: emptyShipmentSelection(), saved: null };
  const state = JSON.parse(raw);
  if (state?.version !== 1) throw new Error('Unsupported shipment plan.');
  function clean(selection) {
    if (!selection || !Array.isArray(selection.goals) || !Array.isArray(selection.unlocked)) {
      throw new Error('Unreadable shipment plan.');
    }
    const available = values => [...new Set(values.filter(id => typeof id === 'string' && model.byId.has(id)))];
    return { goals: available(selection.goals), unlocked: available(selection.unlocked) };
  }
  return { version: 1, draft: clean(state.draft), saved: state.saved === null ? null : clean(state.saved) };
}

export const graphNodeWidth = 158;
export const graphNodeHeight = 152;

export function layoutShipmentGraph(orderedNodes) {
  const byId = new Map(orderedNodes.map(node => [node.id, node]));
  const children = new Map(orderedNodes.map(node => [node.id, []]));
  const roots = [];
  const depth = new Map();
  for (const node of orderedNodes) {
    const parents = node.prerequisites.filter(id => byId.has(id));
    depth.set(node.id, parents.length ? 1 + Math.max(...parents.map(id => depth.get(id))) : 0);
    if (parents.length) children.get(parents[0]).push(node.id);
    else roots.push(node.id);
  }
  const positions = new Map();
  const stepX = graphNodeWidth + 40;
  const stepY = graphNodeHeight + 46;
  let leaves = 0;
  function place(id) {
    const descendants = children.get(id);
    const centers = descendants.map(place);
    const x = centers.length ? (centers[0] + centers[centers.length - 1]) / 2 : 30 + leaves++ * stepX;
    positions.set(id, { x, y: 26 + depth.get(id) * stepY });
    return x;
  }
  roots.forEach((id, index) => {
    if (index) leaves += 0.28;
    place(id);
  });
  return {
    positions,
    width: Math.max(230, Math.ceil(60 + (leaves - 1) * stepX + graphNodeWidth)),
    height: 52 + Math.max(0, ...depth.values()) * stepY + graphNodeHeight,
  };
}
