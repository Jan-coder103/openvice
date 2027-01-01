import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, createCityHistory, cityJSON, cityTilesPerSide } from '../src/editor/city.ts';
import { planRoads, planRoundabout, cityLaneGraph } from '../src/editor/city-road-network.ts';
import {
  createCityTraffic, createCityStandingValidator, validateCitySpawn, playPlacementKind, CITY_TRAFFIC_MAX_CARS, trafficHalfExtents,
} from '../src/editor/city-traffic.ts';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalog = createEditorCatalog(createAssetRegistry(manifest));
const P = (x, z) => ({ x, z });

function flatCity(name = 'Traffic') {
  const doc = createCity(512, name, 42, 'city-traffic-' + name.toLowerCase());
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(.25) });
  return doc;
}
function addRoad(doc, history, points, profile) {
  const plan = planRoads(doc, [points], profile);
  assert.equal(plan.error, null, plan.error);
  doc.nextId = Math.max(doc.nextId, plan.nextId);
  history.commit(doc, plan.ops);
}
function crossCity() {
  const doc = flatCity(), history = createCityHistory();
  addRoad(doc, history, [P(-80, 0), P(80, 0)], 'local');
  addRoad(doc, history, [P(0, -80), P(0, 80)], 'avenue');
  addRoad(doc, history, [P(-80, 40), P(80, 40)], 'one-way');
  doc.spawn = P(12, 12);
  return { doc, history };
}

test('F139 editor traffic is bounded, legal-lane only and flows through junctions', () => {
  const { doc } = crossCity();
  const graph = cityLaneGraph(doc);
  const legal = new Set(graph.lanes.map(l => l.id));
  const foot = new Set(graph.foot.map(l => l.id));
  const sim = createCityTraffic(doc);
  assert.ok(sim.size > 0 && sim.size <= CITY_TRAFFIC_MAX_CARS);
  const lanesSeen = new Set();
  let travel = 0, previous = sim.snapshot();
  for (let i = 0; i < 3600; i++) {
    sim.step(1 / 60);
    const current = sim.snapshot();
    assert.ok(current.length <= CITY_TRAFFIC_MAX_CARS);
    for (const [index, car] of current.entries()) {
      assert.ok(legal.has(car.laneId), car.laneId);
      assert.ok(!foot.has(car.laneId), 'no car on a foot lane');
      lanesSeen.add(car.laneId);
      if (previous[index]?.id === car.id)
        travel += Math.hypot(car.x - previous[index].x, car.z - previous[index].z);
    }
    previous = current;
  }
  assert.ok(travel > 1200, 'traffic actually flows: ' + travel.toFixed(0) + ' m in 60 s');
  assert.ok(lanesSeen.size >= 6, 'cars change lanes at junctions: ' + [...lanesSeen].join(','));
  sim.dispose();
});

test('F139 one-way lanes only carry traffic in the authored direction', () => {
  const doc = flatCity('Oneway'), history = createCityHistory();
  addRoad(doc, history, [P(-90, 0), P(90, 0)], 'one-way');
  addRoad(doc, history, [P(90, 0), P(90, 60)], 'one-way');
  addRoad(doc, history, [P(90, 60), P(-90, 60)], 'one-way');
  addRoad(doc, history, [P(-90, 60), P(-90, 0)], 'one-way');
  doc.spawn = P(0, 30);
  const sim = createCityTraffic(doc);
  assert.ok(sim.size > 0);
  for (let i = 0; i < 1800; i++) {
    sim.step(1 / 60);
    for (const car of sim.snapshot()) {
      // Eastbound leg at z~1.75 must head east; westbound leg at z~58 west.
      if (Math.abs(car.z) < 1 && Math.abs(car.x) < 80) assert.ok(Math.sin(car.yaw) > .9, 'eastbound ' + car.yaw);
      if (Math.abs(car.z - 60) < 1 && Math.abs(car.x) < 80) assert.ok(Math.sin(car.yaw) < -.9, 'westbound ' + car.yaw);
    }
  }
  sim.dispose();
});

test('F139 toggle disposal is immediate and never alters the saved graph', () => {
  const { doc } = crossCity();
  const before = cityJSON(doc);
  const sim = createCityTraffic(doc);
  for (let i = 0; i < 300; i++) sim.step(1 / 60);
  assert.ok(sim.size > 0);
  sim.dispose();
  assert.equal(sim.size, 0);
  assert.deepEqual(sim.snapshot(), []);
  sim.step(1 / 60);
  assert.equal(sim.size, 0, 'disposed traffic stays stopped');
  assert.equal(cityJSON(doc), before);
});

test('F139 regeneration keeps cars on unchanged lanes, drops only affected ones', () => {
  const { doc } = crossCity();
  const sim = createCityTraffic(doc);
  for (let i = 0; i < 120; i++) sim.step(1 / 60);
  const same = sim.updateDocument(structuredClone(doc));
  assert.equal(same.removed, 0);
  assert.equal(same.kept, sim.size);
  // Remove the one-way street: only its cars are affected.
  const edited = structuredClone(doc);
  const oneWay = edited.roadEdges.find(e => e.profile === 'one-way');
  edited.roadEdges = edited.roadEdges.filter(e => e.id !== oneWay.id);
  const beforeIds = new Set(sim.snapshot().map(c => c.id));
  const result = sim.updateDocument(edited);
  assert.ok(result.kept > 0, 'unaffected cars keep driving');
  assert.ok(sim.snapshot().every(c => !c.laneId.startsWith(oneWay.id)));
  assert.ok(sim.snapshot().some(c => beforeIds.has(c.id)), 'kept cars retain identity');
  sim.dispose();
});

test('F139 a blocker ahead stops the car instead of driving through', () => {
  const doc = flatCity('Blocker'), history = createCityHistory();
  addRoad(doc, history, [P(-90, 0), P(90, 0)], 'local');
  doc.spawn = P(0, 30);
  const sim = createCityTraffic(doc, { maxCars: 1 });
  assert.equal(sim.size, 1);
  for (let i = 0; i < 240; i++) sim.step(1 / 60);
  const car = sim.snapshot()[0];
  assert.ok(car.speed > 2, 'car is moving before the blocker');
  // Vehicle-sized blocker: F148 bypass only passes small blockers.
  const blocker = {
    x: car.x + Math.sin(car.yaw) * 14, z: car.z + Math.cos(car.yaw) * 14, radius: 2.4,
  };
  for (let i = 0; i < 600; i++) sim.step(1 / 60, [blocker]);
  const stopped = sim.snapshot()[0];
  assert.equal(stopped.id, car.id);
  assert.ok(stopped.speed < .05, 'car waits behind the blocker');
  assert.ok(Math.hypot(stopped.x - blocker.x, stopped.z - blocker.z) > 3,
    'car does not reach the blocker');
  sim.dispose();
});

test('F139 spawn validation rejects missing, wet and occupied starts', () => {
  const doc = flatCity('Spawn');
  assert.equal(validateCitySpawn(doc, catalog).ok, false);
  doc.spawn = P(300, 300);
  assert.match(validateCitySpawn(doc, catalog).error, /water/);
  doc.spawn = P(0, 0);
  assert.equal(validateCitySpawn(doc, catalog).ok, true);
  doc.placements.push({
    id: 'placement-1', assetId: 'legacy:house', point: P(0, 0), yaw: 0,
    scale: 1, origin: 'manual', parcelId: null, role: 'static',
  });
  assert.match(validateCitySpawn(doc, catalog).error, /inside a placed object/);
  doc.placements[0].point = P(30, 30);
  assert.equal(validateCitySpawn(doc, catalog).ok, true);
});

test('F149 play placement kinds: every available vehicle drivable, plane solid', () => {
  const placement = (assetId, role = 'static', authored) => ({
    id: 'p-' + assetId, assetId, point: P(0, 0), yaw: 0, scale: 1,
    origin: 'manual', parcelId: null, role,
    ...(authored ? { authored } : {}),
  });
  assert.equal(playPlacementKind(catalog, placement('family-minivan-924de0', 'vehicle-spawn')), 'drivable');
  assert.equal(playPlacementKind(catalog, placement('legacy:pickup')), 'drivable');
  // No width exclusion and no medium exclusion any more: bicycle,
  // motorcycle, boat, jet ski, rescue ship and helicopter all drive.
  for (const assetId of [
    'city-bicycle-5b67d1', 'codex-sport-motorbike', 'codex-motor-scooter',
    'cargo-forklift-91f591', 'city-bus-49fd97', 'garbage-truck-a7ffbf',
    'small-fishing-boat-4ac0e3', 'codex-jet-ski',
    'procedural-coast-guard-rescue-ship', 'helicopter-9d1986',
  ]) {
    assert.equal(playPlacementKind(catalog, placement(assetId)), 'drivable', assetId);
    assert.equal(playPlacementKind(catalog, placement(assetId, 'vehicle-spawn')), 'drivable', assetId);
  }
  // Authored original-copy vehicles drive like the original's parked
  // cars; authored detail/facade art keeps its authored collision.
  const authored = { sourceId: 'x', axisScale: [1, 1, 1], baseY: 0 };
  assert.equal(playPlacementKind(catalog,
    placement('family-minivan-924de0', 'static', authored)), 'drivable');
  assert.equal(playPlacementKind(catalog,
    placement('helicopter-9d1986', 'static', authored)), 'drivable');
  // The plane is explicitly unavailable until issue #205.
  assert.equal(playPlacementKind(catalog,
    placement('single-engine-light-aircraft-24478f', 'vehicle-spawn')), 'solid');
  assert.equal(playPlacementKind(catalog,
    placement('single-engine-light-aircraft-24478f')), 'solid');
  const building = catalog.entries.find(e => e.category === 'buildings');
  assert.equal(playPlacementKind(catalog, placement(building.id)), 'solid');
  const character = catalog.entries.find(e => e.category === 'characters');
  assert.equal(playPlacementKind(catalog, placement(character.id, 'actor-marker')), 'inert');
  const plant = catalog.entries.find(e => e.category === 'vegetation');
  assert.equal(playPlacementKind(catalog, placement(plant.id)), 'visual');
});

test('F139 play snapshot is separate: draft and undo history survive untouched', () => {
  const { doc, history } = crossCity();
  const before = cityJSON(doc);
  const snapshot = structuredClone(doc);
  // Simulate a play session mutating only its own snapshot.
  snapshot.spawn = P(-40, -40);
  snapshot.placements.push({
    id: 'play-only', assetId: 'legacy:minivan', point: P(5, 5), yaw: 1,
    scale: 1, origin: 'manual', parcelId: null, role: 'static',
  });
  assert.equal(cityJSON(doc), before);
  assert.ok(history.canUndo());
  history.undo(doc);
  assert.notEqual(cityJSON(doc), before);
  history.redo(doc);
  const restored = JSON.parse(cityJSON(doc)), original = JSON.parse(before);
  restored.revision = original.revision;
  assert.deepEqual(restored, original, 'exact redo after the play round trip');
});

test('F147 checkpoint validator rejects edited-over, re-terraformed and wet places', () => {
  const doc = flatCity('Checkpoint');
  for (const tile of doc.tiles) tile.heights = Array(289).fill(10);
  doc.spawn = P(4, 4);
  assert.equal(validateCitySpawn(doc, catalog).ok, true);
  const standing = () => createCityStandingValidator(doc, catalog);
  // Captured on open grass at support 10: restores at that level.
  const open = standing().validate(P(20, 20), { preferredY: 10 });
  assert.equal(open.ok, true);
  assert.equal(open.y, 10);
  // A ranch house built over the checkpoint (same revision) blocks it,
  // even though the terrain support still exists under the house.
  doc.placements.push({
    id: 'ranch-1', assetId: 'legacy:house', point: P(20, 20), yaw: 0,
    scale: 1, origin: 'manual', parcelId: null, role: 'static',
  });
  assert.deepEqual(standing().validate(P(20, 20), { preferredY: 10 }),
    { ok: false, reason: 'occupied' });
  doc.placements.length = 0;
  // Re-terraformed: support moved 5 m away from the captured level.
  for (const tile of doc.tiles) tile.heights = Array(289).fill(15);
  assert.deepEqual(standing().validate(P(20, 20), { preferredY: 10 }),
    { ok: false, reason: 'support-moved' });
  // Water and outside never validate, with or without a captured level.
  assert.equal(standing().validate(P(300, 300), { preferredY: 10 }).ok, false);
  const wet = flatCity('WetCheckpoint');
  for (const tile of wet.tiles) tile.surfaces = [0, 256];
  assert.deepEqual(createCityStandingValidator(wet, catalog)
    .validate(P(0, 0), { preferredY: .25 }), { ok: false, reason: 'water' });
  // Invalid spawn stays invalid through the shared validator.
  wet.spawn = P(0, 0);
  assert.match(validateCitySpawn(wet, catalog).error, /water/);
});

test('F147 bridge deck and underpass checkpoints restore on their own level', () => {
  const doc = flatCity('Levels'), history = createCityHistory();
  addRoad(doc, history, [P(0, -80), P(0, 80)], 'local');
  addRoad(doc, history, [P(-70, 0), P(70, 0)], 'bridge');
  const standing = createCityStandingValidator(doc, catalog);
  const supports = standing.supports(P(0, 0));
  assert.ok(supports.some(s => s.kind === 'bridge' && s.y > 4), JSON.stringify(supports));
  assert.ok(supports.some(s => s.kind !== 'bridge' && s.y < 1), JSON.stringify(supports));
  const deckY = supports.find(s => s.kind === 'bridge').y;
  const underY = supports.find(s => s.kind !== 'bridge').y;
  const deck = standing.validate(P(0, 0), { preferredY: deckY });
  assert.equal(deck.ok, true, JSON.stringify(deck));
  assert.equal(deck.kind, 'bridge');
  const under = standing.validate(P(0, 0), { preferredY: underY });
  assert.equal(under.ok, true, JSON.stringify(under));
  assert.ok(under.y < 1, 'underpass stays under the deck');
  // Legacy checkpoint without a level takes the visible deck.
  assert.equal(standing.validate(P(0, 0)).kind, 'bridge');
});

test('F147 solid bounds are indexed in every intersected cell, height-aware', () => {
  const doc = flatCity('BigFootprint');
  doc.spawn = P(-60, -60);
  // 60 m wide facade centred at the origin: its far end sits several
  // 16 m grid cells away from the placement centre.
  doc.placements.push({
    id: 'wide-1', assetId: 'legacy:house', point: P(0, 0), yaw: 0,
    scale: 1, origin: 'manual', parcelId: null, role: 'static',
    authored: {
      sourceId: 'test', axisScale: [1, 1, 1], baseY: .25,
      facade: { kind: 'supermarket', width: 60, depth: 20, style: 0 },
    },
  });
  const standing = createCityStandingValidator(doc, catalog);
  assert.equal(standing.footprintBlocked(P(28, 0), .35, .25, 2.09), true,
    'far end of a large footprint blocks');
  assert.equal(standing.footprintBlocked(P(-28, 9), .35, .25, 2.09), true);
  assert.equal(standing.validate(P(28, 0), { preferredY: .25 }).ok, false);
  // Above the roof span the same footprint no longer blocks.
  assert.equal(standing.footprintBlocked(P(28, 0), .35, 20, 22), false);
  assert.equal(standing.footprintBlocked(P(40, 0), .35, .25, 2.09), false,
    'clear of the footprint');
});

test('F147 authored spawn tolerates a parked car, checkpoint does not', () => {
  const doc = flatCity('SpawnTolerance');
  doc.spawn = P(0, 9);
  doc.placements.push({
    id: 'parked-1', assetId: 'legacy:minivan', point: P(2.4, 9), yaw: Math.PI / 2,
    scale: 1, origin: 'manual', parcelId: null, role: 'vehicle-spawn',
  });
  assert.equal(validateCitySpawn(doc, catalog).ok, true,
    'existing maps with a close spawn stay playable');
  assert.equal(createCityStandingValidator(doc, catalog)
    .validate(P(0, 9), { preferredY: .25 }).ok, false,
    'full capsule clearance for restored checkpoints');
});

test('F148 traffic variants, signal heads, honk and player-near recycling', () => {
  const { doc } = crossCity();
  const sim = createCityTraffic(doc);
  assert.equal(CITY_TRAFFIC_MAX_CARS, 10, 'cap matches original traffic cap');
  for (const car of sim.snapshot()) {
    assert.ok(car.variant >= 0 && car.variant <= 6, 'shared fleet variant');
    assert.equal(car.honkBlocked, false);
  }
  // Animated signal heads near the junction with shared colours.
  const view = { min: P(-40, -40), max: P(40, 40) };
  const heads = sim.signalVisuals(P(0, 0), view);
  assert.ok(heads.length > 0, 'signal heads at gated junction');
  assert.ok(heads.every(head => ['red', 'amber', 'green'].includes(head.color)));
  const colors = new Set();
  for (let i = 0; i < 1800; i++) {
    sim.step(1 / 60);
    for (const head of sim.signalVisuals(P(0, 0), view)) colors.add(head.color);
  }
  assert.ok(colors.size >= 2, 'signals animate: ' + [...colors]);
  // Player-near recycling: far cars leave, new ones spawn near.
  sim.update(P(70, 70), { min: P(60, 60), max: P(80, 80) }, true);
  for (const car of sim.snapshot())
    assert.ok(Math.hypot(car.x - 70, car.z - 70) <= 120, 'no far leftover');
  sim.dispose();
});

test('F148 honk-tagged vehicle blocker holds the car, pedestrian is bypassed', () => {
  const doc = flatCity('Honk'), history = createCityHistory();
  addRoad(doc, history, [P(-90, 0), P(90, 0)], 'avenue');
  doc.spawn = P(0, 30);
  const sim = createCityTraffic(doc, { maxCars: 1 });
  for (let i = 0; i < 240; i++) sim.step(1 / 60);
  const car = sim.snapshot()[0];
  const blocker = {
    x: car.x + Math.sin(car.yaw) * 12, z: car.z + Math.cos(car.yaw) * 12,
    radius: 2.4, honk: true,
  };
  for (let i = 0; i < 600; i++) sim.step(1 / 60, [blocker]);
  const held = sim.snapshot()[0];
  assert.ok(held.speed < .05 && held.honkBlocked, 'held car reports honkBlocked');
  sim.dispose();
  // Small blocker: bypass offset lets the car pass instead of stopping.
  const sim2 = createCityTraffic(doc, { maxCars: 1 });
  for (let i = 0; i < 240; i++) sim2.step(1 / 60);
  const car2 = sim2.snapshot()[0];
  const pedestrian = {
    x: car2.x + Math.sin(car2.yaw) * 16, z: car2.z + Math.cos(car2.yaw) * 16,
    radius: .4,
  };
  let passed = false;
  // Shared lane controller: the car waits BYPASS_WAIT behind the
  // pedestrian, backs up for room if needed and passes on the
  // validated corridor, exactly like original-world traffic.
  for (let i = 0; i < 1800; i++) {
    sim2.step(1 / 60, [pedestrian]);
    const current = sim2.snapshot()[0];
    const forward = (current.x - pedestrian.x) * Math.sin(car2.yaw)
      + (current.z - pedestrian.z) * Math.cos(car2.yaw);
    if (forward > 4) passed = true;
  }
  assert.ok(passed, 'car bypasses the pedestrian');
  sim2.dispose();
});

test('F148 review: small blocker never relaxes the large-blocker gap', () => {
  const doc = flatCity('MixedBlockers'), history = createCityHistory();
  addRoad(doc, history, [P(-90, 0), P(90, 0)], 'avenue');
  doc.spawn = P(0, 30);
  const sim = createCityTraffic(doc, { maxCars: 1 });
  for (let i = 0; i < 240; i++) sim.step(1 / 60);
  const car = sim.snapshot()[0];
  const ahead = (d) => ({
    x: car.x + Math.sin(car.yaw) * d, z: car.z + Math.cos(car.yaw) * d,
  });
  const pedestrian = { ...ahead(14), radius: .45 };
  const large = { ...ahead(21), radius: 2.4, halfWidth: 1.1, halfLength: 2.4,
    yaw: car.yaw, honk: true };
  let minPedestrian = Infinity, minLarge = Infinity;
  for (let i = 0; i < 900; i++) {
    sim.step(1 / 60, [pedestrian, large]);
    const current = sim.snapshot()[0];
    minPedestrian = Math.min(minPedestrian,
      Math.hypot(current.x - pedestrian.x, current.z - pedestrian.z));
    minLarge = Math.min(minLarge,
      Math.hypot(current.x - large.x, current.z - large.z));
  }
  const stopped = sim.snapshot()[0];
  assert.ok(stopped.speed < .05, 'waits instead of squeezing through');
  assert.ok(minLarge > 5.5, 'large-blocker gap kept: ' + minLarge.toFixed(2));
  assert.ok(minPedestrian > 2.8, 'pedestrian not clipped: ' + minPedestrian.toFixed(2));
  sim.dispose();
  // Model-size-aware extents: a bus is not a 2.4 m constant.
  assert.ok(trafficHalfExtents(4).halfLength > 4.6, 'bus half length');
  assert.ok(trafficHalfExtents(6).halfLength < .8, 'bicycle half length');
});

test('F148 review: play admission is offscreen, readiness-gated, no seeding', () => {
  const { doc } = crossCity();
  const sim = createCityTraffic(doc, { mode: 'play' });
  assert.equal(sim.size, 0, 'constructor seeds nothing in play mode');
  const player = P(0, 12), view = { min: P(-18, -6), max: P(18, 30) };
  sim.update(player, view, false, { ready: () => false });
  assert.equal(sim.size, 0, 'unloaded neighbourhood admits nobody');
  for (let i = 0; i < 240; i++) {
    sim.step(1 / 60);
    sim.update(player, view, false, { ready: () => true });
  }
  assert.ok(sim.size > 0, 'ready neighbourhood admits traffic');
  for (const car of sim.snapshot()) {
    const d = Math.hypot(car.x - player.x, car.z - player.z);
    assert.ok(d > 20, 'no spawn on top of the stopped player: ' + d.toFixed(1));
  }
  // Far teleport: admission follows the player, far cars recycle.
  const far = P(70, 70), farView = { min: P(52, 52), max: P(88, 88) };
  for (let i = 0; i < 600; i++) {
    sim.step(1 / 60);
    sim.update(far, farView, true, { ready: () => true });
  }
  for (const car of sim.snapshot())
    assert.ok(Math.hypot(car.x - far.x, car.z - far.z) <= 120,
      'no far leftover after teleport');
  sim.dispose();
});

test('F148 review: signal heads light existing placements, no extra poles', () => {
  const { doc } = crossCity();
  const placements = doc.placements.filter(p => p.assetId === 'traffic-light-5e5ae6');
  assert.ok(placements.length >= 2, 'road furniture created signal placements: '
    + placements.length);
  const sim = createCityTraffic(doc);
  const view = { min: P(-40, -40), max: P(40, 40) };
  const heads = sim.signalVisuals(P(0, 0), view);
  assert.equal(heads.length, placements.length,
    'exactly one head per existing placement, no duplicates');
  assert.deepEqual(heads.map(h => h.id).sort(), placements.map(p => p.id).sort(),
    'canonical placement identity');
  for (const head of heads) {
    assert.equal(head.pole, false, 'no second pole rendered');
    const placement = placements.find(p => p.id === head.id);
    assert.equal(head.x, placement.point.x);
    assert.equal(head.z, placement.point.z);
    assert.equal(head.yaw, placement.yaw);
    assert.ok(Math.abs(head.x) > 4.5 || Math.abs(head.z) > 4.5,
      'pole outside the junction box: ' + head.x + ',' + head.z);
    for (const stop of head.stops)
      // Footprint edge of the crossing road plus the shared gap:
      // avenue approach over the local street paints at 3.5 m.
      assert.ok(Math.hypot(stop.x, stop.z) > 3.4,
        'stop line outside crossing geometry');
  }
  // Suppressing one placement removes exactly its head.
  const edited = structuredClone(doc);
  const removed = placements[0];
  edited.placements = edited.placements.filter(p => p.id !== removed.id);
  edited.roadFurnitureSuppressions = [removed.id];
  sim.updateDocument(edited);
  const after = sim.signalVisuals(P(0, 0), view);
  assert.equal(after.length, placements.length - 1);
  assert.ok(!after.some(h => h.id === removed.id), 'suppressed head not recreated');
  sim.dispose();
});

// F148 review P1: deterministic dense Play fixture from the review.
// SAT penetration of every same-height NPC pair with real variant
// half extents; no persistent physical overlap and legal flow.
function penetration(a, b) {
  const ea = trafficHalfExtents(a.variant), eb = trafficHalfExtents(b.variant);
  const axes = [[Math.sin(a.yaw), Math.cos(a.yaw)], [Math.cos(a.yaw), -Math.sin(a.yaw)],
    [Math.sin(b.yaw), Math.cos(b.yaw)], [Math.cos(b.yaw), -Math.sin(b.yaw)]];
  let min = Infinity;
  for (const [ax, az] of axes) {
    const d = Math.abs((b.x - a.x) * ax + (b.z - a.z) * az);
    const ra = ea.halfLength * Math.abs(Math.sin(a.yaw) * ax + Math.cos(a.yaw) * az)
      + ea.halfWidth * Math.abs(Math.cos(a.yaw) * ax - Math.sin(a.yaw) * az);
    const rb = eb.halfLength * Math.abs(Math.sin(b.yaw) * ax + Math.cos(b.yaw) * az)
      + eb.halfWidth * Math.abs(Math.cos(b.yaw) * ax - Math.sin(b.yaw) * az);
    if (ra + rb - d <= 0) return 0;
    min = Math.min(min, ra + rb - d);
  }
  return min;
}
function runPlayFixture(sim, steps) {
  const player = P(0, 0), view = { min: P(-15, -15), max: P(15, 15) };
  let overlapSteps = 0, maxPenetration = 0, travel = 0, laneChanges = 0;
  const previous = new Map(), previousLane = new Map();
  for (let i = 0; i < steps; i++) {
    sim.update(player, view, true, { ready: () => true });
    sim.step(1 / 60);
    const cars = sim.snapshot();
    let stepMax = 0;
    for (let a = 0; a < cars.length; a++)
      for (let b = a + 1; b < cars.length; b++) {
        if (Math.abs(cars[a].y - cars[b].y) > 1) continue;
        stepMax = Math.max(stepMax, penetration(cars[a], cars[b]));
      }
    if (stepMax > .05) overlapSteps++;
    maxPenetration = Math.max(maxPenetration, stepMax);
    for (const car of cars) {
      const before = previous.get(car.id);
      if (before) travel += Math.hypot(car.x - before.x, car.z - before.z);
      if (previousLane.has(car.id) && previousLane.get(car.id) !== car.laneId)
        laneChanges++;
      previous.set(car.id, car);
      previousLane.set(car.id, car.laneId);
    }
  }
  return { overlapSteps, maxPenetration, travel, laneChanges };
}

test('F148 review P1: avenue X/T fixture has no overlap and keeps flowing', () => {
  const doc = flatCity('ReviewP1'), history = createCityHistory();
  addRoad(doc, history, [P(-100, 0), P(100, 0)], 'avenue');
  addRoad(doc, history, [P(0, -100), P(0, 100)], 'avenue');
  addRoad(doc, history, [P(-100, 45), P(100, 45)], 'avenue');
  doc.spawn = P(0, 0);
  const sim = createCityTraffic(doc, { mode: 'play' });
  // Painted stop lines use the footprint geometry: avenue carriage
  // half 6.5 m plus the shared .5 m gap before the node.
  const heads = sim.signalVisuals(P(0, 0), { min: P(-15, -15), max: P(15, 15) });
  assert.ok(heads.length > 0);
  const nearStops = heads.flatMap(head => head.stops)
    .filter(stop => Math.hypot(stop.x, stop.z) < 15);
  assert.ok(nearStops.length > 0);
  for (const stop of nearStops) {
    const distance = Math.hypot(stop.x, stop.z);
    assert.ok(distance > 6.9 && distance < 8.6,
      'painted stop at footprint edge: ' + distance.toFixed(2));
  }
  const result = runPlayFixture(sim, 7200);
  assert.equal(result.overlapSteps, 0,
    'no step with penetration >5 cm, max ' + result.maxPenetration.toFixed(3));
  assert.ok(result.maxPenetration <= .05);
  assert.ok(result.travel > 3000,
    'legal flow continues: ' + result.travel.toFixed(0) + ' m in 120 s');
  assert.ok(result.laneChanges >= 20,
    'cars traverse junctions: ' + result.laneChanges);
  sim.dispose();
});

test('F148 review P1: roundabout fixture has no overlap and keeps flowing', () => {
  const doc = flatCity('ReviewRoundabout'), history = createCityHistory();
  const ring = planRoundabout(doc, P(0, 0), 18);
  assert.equal(ring.error, null, ring.error);
  doc.nextId = Math.max(doc.nextId, ring.nextId);
  history.commit(doc, ring.ops);
  addRoad(doc, history, [P(18, 0), P(100, 0)], 'avenue');
  addRoad(doc, history, [P(-18, 0), P(-100, 0)], 'avenue');
  addRoad(doc, history, [P(0, 18), P(0, 100)], 'avenue');
  addRoad(doc, history, [P(0, -18), P(0, -100)], 'avenue');
  doc.spawn = P(0, 0);
  const sim = createCityTraffic(doc, { mode: 'play' });
  const result = runPlayFixture(sim, 3600);
  assert.equal(result.overlapSteps, 0,
    'no step with penetration >5 cm, max ' + result.maxPenetration.toFixed(3));
  assert.ok(result.maxPenetration <= .05);
  assert.ok(result.travel > 1500,
    'legal flow continues: ' + result.travel.toFixed(0) + ' m in 60 s');
  assert.ok(result.laneChanges >= 20,
    'cars enter, circulate and exit: ' + result.laneChanges);
  sim.dispose();
});
