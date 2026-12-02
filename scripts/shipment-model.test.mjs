import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createShipmentModel, layoutShipmentGraph, readShipmentPlan, shipmentPlan } from '../src/lib/shipment-model.mjs';

const snapshot = JSON.parse(await readFile(new URL('../src/data/shipments.json', import.meta.url), 'utf8'));
const model = createShipmentModel(snapshot.nodes);
const scales = 'cargo_open_workbench_upgrade_additional_slot_2';
const engine = 'cargo_production_workbench_upgrade_engine_1';
const laboratory = 'meth_lab_1';

test('the Shipment snapshot contains eight complete, ordered branches and excludes conflicts', () => {
  assert.equal(model.byId.size, 170);
  assert.equal(snapshot.branches.length, 8);
  for (const branch of snapshot.branches) {
    assert.equal(snapshot.nodes.filter(node => node.branch === branch.name).length, branch.count);
  }
  const order = new Map(model.ordered.map((node, index) => [node.id, index]));
  for (const node of model.ordered) {
    for (const parent of node.prerequisites) {
      assert.ok(order.get(parent) < order.get(node.id), node.id);
    }
  }
  assert.equal(model.byId.has('frag_grenade_1'), false);
  assert.equal(model.byId.has('smoke_grenade_1'), false);
});

test('a single production goal counts its research chain and listed gate', () => {
  const plan = shipmentPlan({ goals: [scales], unlocked: [] }, model);
  assert.deepEqual(plan.pending.map(node => node.id), [laboratory, 'cargo_workbench_lab_table_1', scales]);
  assert.equal(plan.knownCost, 185000);
  assert.equal(plan.tier, 2);
  assert.equal(plan.years, 335);
});

test('a two-goal plan counts a shared laboratory once and removes completed research costs', () => {
  const plan = shipmentPlan({ goals: [scales, engine], unlocked: [] }, model);
  assert.equal(plan.required.size, 5);
  assert.equal(plan.knownCost, 215000);
  const withProgress = shipmentPlan({ goals: [scales, engine], unlocked: [laboratory] }, model);
  assert.equal(withProgress.knownCost, 55000);
  assert.equal(withProgress.pending.length, 4);
  assert.deepEqual(withProgress.done.map(node => node.id), [laboratory]);
});

test('invalid dependency graphs fail before any total can be calculated', () => {
  const node = (id, prerequisites, cost = 100) => ({ id, prerequisites, cost });
  assert.throws(() => createShipmentModel([node('x', ['missing'])]), /Missing/);
  assert.throws(() => createShipmentModel([node('x', ['y']), node('y', ['x'])]), /cycle/);
  assert.throws(() => createShipmentModel([node('x', []), node('x', [])]), /Duplicate/);
  assert.throws(() => createShipmentModel([node('x', [], -1)]), /Invalid research/);
  const partial = createShipmentModel([node('a', [], 0), node('b', ['a'], null)]);
  const plan = shipmentPlan({ goals: ['b'], unlocked: [] }, partial);
  assert.equal(plan.unknownCost, 1);
  assert.equal(plan.knownCost, 0);
});

test('a saved explicit plan and its draft restore without duplicate or retired IDs', () => {
  const raw = JSON.stringify({ version: 1, draft: { goals: [scales, scales, 'retired'], unlocked: [laboratory] },
    saved: { goals: [engine], unlocked: [] } });
  const restored = readShipmentPlan(raw, model);
  assert.deepEqual(restored.draft, { goals: [scales], unlocked: [laboratory] });
  assert.deepEqual(restored.saved, { goals: [engine], unlocked: [] });
  assert.throws(() => readShipmentPlan('{', model));
  assert.throws(() => readShipmentPlan('{"version":2}', model), /Unsupported/);
});

test('graph layout places each prerequisite above its dependent, including the shared-root example', () => {
  const plan = shipmentPlan({ goals: [scales, engine], unlocked: [laboratory] }, model);
  const graph = layoutShipmentGraph(model.ordered.filter(node => plan.required.has(node.id)));
  const root = graph.positions.get(laboratory);
  const left = graph.positions.get('cargo_workbench_lab_table_1');
  const right = graph.positions.get('cargo_production_workbench_1');
  assert.ok(left.x < root.x && root.x < right.x);
  assert.ok(root.y < left.y && left.y < graph.positions.get(scales).y);
  assert.equal(left.y, right.y);
  for (const branch of snapshot.branches) {
    const nodes = model.ordered.filter(node => node.branch === branch.name);
    const positions = layoutShipmentGraph(nodes).positions;
    assert.equal(positions.size, nodes.length);
    for (const node of nodes) for (const parent of node.prerequisites) {
      assert.ok(positions.get(parent).y < positions.get(node.id).y);
    }
  }
});
