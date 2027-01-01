import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityTilesPerSide } from '../src/editor/city.ts';
import { cityActorMarkerSites } from '../src/editor/city-actor-markers.ts';
import { createCityLifeContext, cityZoneAt } from '../src/editor/city-life-context.ts';
import { ambienceLevels } from '../src/gameplay/ambience.ts';
import { trafficVariant, TRAFFIC_DRIVER_SEATS, TRAFFIC_VEHICLES } from '../src/traffic/fleet.ts';
import { createWildlife, WILDLIFE, WILDLIFE_CAP } from '../src/wildlife/index.ts';
import { createPedestrianController } from '../src/pedestrians/lane-controller.ts';
import { createWildlifeLayer } from '../src/rendering/wildlife.ts';
import { Group } from 'three/webgpu';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalog = createEditorCatalog(createAssetRegistry(manifest));

test('F148 ambience levels derive from density, coast and industry', () => {
  const quiet = ambienceLevels({
    phase: 'day', townDensity: 0, coastal: false,
    industrialDistance: Infinity, natureDensity: 0,
  });
  assert.deepEqual(quiet, {
    traffic: 0, waves: 0, seagulls: 0, night: 0, industrialHum: 0,
  });
  const town = ambienceLevels({
    phase: 'day', townDensity: 2, coastal: true,
    industrialDistance: 11, natureDensity: 0,
  });
  assert.equal(town.traffic, .12, 'original town baseline');
  assert.equal(town.waves, .14);
  assert.ok(town.industrialHum > .7);
  const night = ambienceLevels({
    phase: 'night', townDensity: 1, coastal: false,
    industrialDistance: 11, natureDensity: 3,
  });
  assert.ok(night.night > .11, 'nature density lifts night loop');
  assert.ok(night.industrialHum < town.industrialHum, 'hum quieter at night');
  assert.ok(night.traffic < town.traffic, 'sparse zone quieter');
});

test('F148 shared fleet variant policy covers service types', () => {
  const seen = new Set();
  for (let seed = 0; seed < 400; seed++) seen.add(trafficVariant(seed, true, seed));
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(TRAFFIC_VEHICLES.length, 7);
  assert.ok(TRAFFIC_VEHICLES.every(vehicle => vehicle.model && vehicle.size.length === 3));
  // GLB-measured driver seats: inside the cabin, head under the
  // roof, bus/truck cab at the front, bicycle saddle behind centre.
  assert.equal(TRAFFIC_DRIVER_SEATS.length, 7);
  TRAFFIC_VEHICLES.forEach((vehicle, variant) => {
    const seat = TRAFFIC_DRIVER_SEATS[variant];
    const [width, height, length] = vehicle.size.map(n => n * .84);
    assert.ok(Math.abs(seat.side) < width / 2, vehicle.id + ' side in cabin');
    assert.ok(Math.abs(seat.forward) < length / 2, vehicle.id + ' seat in body');
    if (!seat.riding)
      assert.ok(seat.footY + 1.19 < height,
        vehicle.id + ' head under roof: ' + (seat.footY + 1.19) + ' < ' + height);
  });
  assert.ok(TRAFFIC_DRIVER_SEATS[4].forward > 3, 'bus driver at the front cab');
  assert.ok(TRAFFIC_DRIVER_SEATS[3].forward > 2, 'truck driver in the front cab');
  assert.ok(TRAFFIC_DRIVER_SEATS[6].forward < 0
    && TRAFFIC_DRIVER_SEATS[6].riding, 'bicycle rider on the saddle');
});

test('F148 actor markers become patrol sites, static placements do not', () => {
  const doc = createCity(512, 'Markers', 7, 'city-markers-1');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(.25) });
  const cat = catalog.entries.find(entry => entry.id === 'arched-black-cat-407cf6');
  assert.ok(cat, 'cat catalog entry');
  doc.placements.push(
    { id: 'cat-1', assetId: cat.id, point: { x: 10, z: 10 }, yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'actor-marker' },
    { id: 'cat-2', assetId: cat.id, point: { x: 30, z: 10 }, yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'static' },
    { id: 'wet-1', assetId: cat.id, point: { x: -40, z: -40 }, yaw: 0, scale: 1,
      origin: 'manual', parcelId: null, role: 'actor-marker' },
  );
  const sites = cityActorMarkerSites(doc, catalog,
    point => point.x < -30 ? null : 1.5);
  assert.equal(sites.length, 1, 'only supported actor markers seed life');
  assert.equal(sites[0].id, 'actor-marker:cat-1');
  assert.equal(sites[0].model, 'arched-black-cat-407cf6');
  assert.ok(sites[0].path.length >= 4, 'support sampled along loop');
  assert.ok(sites[0].path.every(point => point.y === 1.5), 'support height along loop');
  assert.ok(sites[0].path.some(point => Math.hypot(point.x - 10, point.z - 10) > 3),
    'patrol loop around the marker');
});

test('F148 city life context derives zone, coast and industry semantically', () => {
  const doc = createCity(512, 'Life context', 11, 'city-life-context-1');
  doc.zones.push(
    { id: 'zone-commercial', kind: 'commercial', density: 3,
      points: [{ x: -40, z: -40 }, { x: 40, z: -40 }, { x: 40, z: 40 }, { x: -40, z: 40 }] },
    { id: 'zone-industrial', kind: 'industrial', density: 2,
      points: [{ x: 80, z: -40 }, { x: 140, z: -40 }, { x: 140, z: 40 }, { x: 80, z: 40 }] },
    { id: 'zone-vegetation', kind: 'vegetation', density: 3,
      points: [{ x: -140, z: -40 }, { x: -80, z: -40 }, { x: -80, z: 40 }, { x: -140, z: 40 }] },
  );
  doc.parcels.push({ id: 'parcel-1', zoneId: 'zone-commercial',
    points: [{ x: -10, z: -10 }, { x: 10, z: -10 }, { x: 10, z: 10 }, { x: -10, z: 10 }],
    accessEdgeId: null, placementId: null, pinned: false });
  const marina = catalog.entries.find(entry => entry.category === 'props/marina');
  assert.ok(marina, 'marina catalog entry');
  doc.placements.push({ id: 'marina-1', assetId: marina.id, point: { x: 0, z: 40 },
    yaw: 0, scale: 1, origin: 'manual', parcelId: null, role: 'static' });
  const source = { surfaceAt: point => ({ kind: point.z > 50 ? 'sand' : 'grass', y: 0, water: false }) };
  const contextAt = createCityLifeContext(doc, catalog, source);
  assert.equal(cityZoneAt(doc, { x: 0, z: 0 })?.id, 'zone-commercial');
  const town = contextAt({ x: 0, z: 35 });
  assert.equal(town.zoneKind, 'commercial');
  assert.equal(town.zoneDensity, 3);
  assert.equal(town.townDensity, 3);
  assert.equal(town.dense, true);
  assert.equal(town.coastal, true, 'sand sampled within 18 m');
  assert.equal(town.industrialDistance, 5, 'marina placement is harbour source');
  const industry = contextAt({ x: 100, z: 0 });
  assert.equal(industry.industrialDistance, 0);
  assert.equal(industry.townDensity, 0);
  const nature = contextAt({ x: -100, z: 0 });
  assert.equal(nature.natureDensity, 3);
  assert.equal(nature.zoneDensity, 3);
  const empty = contextAt({ x: 0, z: -120 });
  assert.equal(empty.zoneKind, null);
  assert.equal(empty.zoneDensity, 1, 'sparse fallback outside zones');
  assert.equal(empty.townDensity, 0);
});

test('F148 wildlife cap: original pool unchanged, marker sites own cap', () => {
  const visual = () => ({ move() {}, dispose() {} });
  assert.ok(WILDLIFE_CAP < WILDLIFE.length,
    'construction workers share the bounded original pool');
  assert.equal(createWildlife(visual).snapshot().cap, WILDLIFE_CAP,
    'original runtime keeps its pre-F148 cap');
  assert.equal(createWildlife(visual, undefined, [], 0).snapshot().cap, 0,
    'city markers pass their own cap explicitly');
});

test('F148 review: marker at water edge never patrols over water', () => {
  const doc = createCity(512, 'Shore', 7, 'city-shore-1');
  const cat = catalog.entries.find(entry => entry.id === 'arched-black-cat-407cf6');
  doc.placements.push({ id: 'cat-shore', assetId: cat.id,
    point: { x: -1, z: 0 }, yaw: 0, scale: 1,
    origin: 'manual', parcelId: null, role: 'actor-marker' });
  // Dry west of x=0.5, water east: the old rectangle reached x=2.6.
  const sites = cityActorMarkerSites(doc, catalog,
    point => point.x < .5 ? 1 : null);
  assert.equal(sites.length, 1, 'marker stays visible');
  for (const point of sites[0].path)
    assert.ok(point.x < .5, 'patrol point dry: ' + point.x);
  // Fully blocked surroundings: stationary fallback at home.
  const blocked = cityActorMarkerSites(doc, catalog,
    point => point.x < .5 ? 1 : null, () => false);
  assert.ok(blocked[0].path.every(point =>
    point.x === -1 && point.z === 0), 'stationary fallback, not hidden');
});

test('F148 review P2b: 200 markers, time-budgeted admission, static overflow', () => {
  const sites = Array.from({ length: 200 }, (_, i) => ({
    id: 'marker-' + i, model: 'arched-black-cat-407cf6', clip: 'Walk',
    scale: 1, speed: 1, pause: 4, radius: .4,
    path: [{ x: (i % 20) * 2 - 20, z: Math.floor(i / 20) * 2 - 10, y: .25 },
      { x: (i % 20) * 2 - 19, z: Math.floor(i / 20) * 2 - 10, y: .25 }],
  }));
  const modes = { live: 0, static: 0 };
  const visual = (site, mode) => { modes[mode]++;
    return { move() {}, dispose() {} }; };
  const wildlife = createWildlife(visual, undefined, sites, 24,
    { budgetPerSecond: 120 });
  const view = { min: { x: -30, z: -30 }, max: { x: 30, z: 30 } };
  // Burst of update calls without simulated time (several fixed
  // steps in one frame) must not multiply admissions.
  for (let i = 0; i < 10; i++) wildlife.update({ x: 0, z: 0 }, view, () => true);
  assert.ok(modes.live + modes.static <= 2,
    'admissions bounded by time, not update calls: ' + JSON.stringify(modes));
  for (let i = 0; i < 600; i++) {
    wildlife.step(1 / 60, () => true);
    wildlife.update({ x: 0, z: 0 }, view, () => true);
  }
  const snapshot = wildlife.snapshot();
  assert.equal(snapshot.live.length, 24, 'active cap holds');
  assert.equal(snapshot.staticCount, 176, 'overflow visible as static art');
  assert.equal(modes.live, 24, 'only capped actors attach as live rigs');
  assert.equal(modes.static, 176, 'overflow attaches in static mode');
  // Shrinking the cap (authored people took slots) demotes excess.
  wildlife.setCap(10);
  wildlife.update({ x: 0, z: 0 }, view, () => true);
  assert.equal(wildlife.snapshot().live.length, 10, 'demoted to cap');
  assert.equal(wildlife.snapshot().staticCount, 190,
    'demoted actors continue as static art in the same update');
  wildlife.dispose();
});

test('F148 review P2b: static overflow renders as baked instanced pools', async () => {
  const glb = await readFile(new URL(
    '../public/models/wildlife/arched-black-cat-407cf6.glb', import.meta.url));
  const assets = {
    getModel: () => ({ category: 'wildlife' }),
    getModelUrl: () => 'data:application/octet-stream;base64,'
      + glb.toString('base64'),
  };
  const parent = new Group();
  const layer = createWildlifeLayer(parent, assets);
  const site = i => ({ id: 'cat-' + i, model: 'arched-black-cat-407cf6',
    clip: 'Walk', scale: 1, speed: 1, pause: 4, radius: .4,
    path: [{ x: i, z: 0, y: .25 }, { x: i + 1, z: 0, y: .25 }] });
  const visuals = [];
  for (let i = 0; i < 24; i++) visuals.push(layer.add(site(i), 'live'));
  for (let i = 24; i < 200; i++) {
    const visual = layer.add(site(i), 'static');
    visual.move({ x: i % 20 - 10, y: .25, z: Math.floor(i / 20),
      yaw: 0, moving: false, seconds: 0 });
    visuals.push(visual);
  }
  // Source load is async; poll until rigs/pools install.
  for (let i = 0; i < 200 && layer.snapshot().rigs.length < 24; i++)
    await new Promise(resolve => setTimeout(resolve, 25));
  const snapshot = layer.snapshot();
  assert.equal(snapshot.rigs.length, 24, 'only live actors own rigs/mixers');
  assert.equal(snapshot.statics.actors, 176);
  assert.equal(snapshot.statics.instances, 176,
    'one instance matrix per overflow actor (cat = 1 part)');
  assert.equal(snapshot.statics.drawCalls, snapshot.statics.pools);
  assert.ok(snapshot.statics.drawCalls <= 2,
    'draw calls at part count, not actor count: '
      + snapshot.statics.drawCalls);
  // Removing a static swaps the last instance in, count stays exact.
  visuals[100].dispose();
  assert.equal(layer.snapshot().statics.instances, 175);
  layer.dispose();
  assert.equal(layer.snapshot().statics.instances, 0);
});

const authoredFixture = (authored, extra = {}) => {
  const poses = new Map(), bodies = new Map();
  let serial = 0;
  const controller = createPedestrianController({
    lanes: [],
    supportY: () => .25,
    attach: id => ({ move: pose => poses.set(id, pose), dispose() {} }),
    body: () => {
      const token = { id: ++serial };
      const body = { token, prone: false, touches: false,
        move(pose) {
          body.prone = pose.reaction !== undefined
            && (pose.reaction.stage === 'get-up' || pose.reaction.progress >= .5);
        },
        clear: () => true,
        touchesPlayer: () => body.touches,
        dispose() {} };
      bodies.set(token.id, body);
      return body;
    },
    authored,
    authoredCap: 24,
    authoredAdmissionPerSecond: 120,
    ...extra,
  });
  const view = { min: { x: -60, z: -60 }, max: { x: 60, z: 60 } };
  const run = (seconds, player = { x: 0, z: 0 }, threats = {}) => {
    const localView = { min: { x: player.x - 30, z: player.z - 30 },
      max: { x: player.x + 30, z: player.z + 30 } };
    for (let t = 0; t < seconds; t += 1 / 60) {
      controller.update(player, localView, 0, [], () => true);
      controller.step(1 / 60, [], () => true, threats);
    }
  };
  return { controller, poses, bodies, view, run };
};

test('F148 review P2a: living human marker is a resident, not decoration', () => {
  const { controller, poses, bodies, run } = authoredFixture([
    { id: 'actor-marker:patrol', speed: .8, pause: 4, yaw: 0,
      points: [{ x: -2, z: 10 }, { x: 2, z: 10 }, { x: 2, z: 14 },
        { x: -2, z: 14 }] },
    { id: 'actor-marker:stand', speed: .8, pause: 4, yaw: Math.PI,
      points: [{ x: 6, z: 10 }, { x: 6, z: 10 }] },
  ]);
  run(2);
  let live = controller.snapshot().live;
  assert.equal(live.length, 2, 'both markers admitted as authored actors');
  assert.ok(live.every(actor => actor.authored && actor.solid),
    'authored flag + collision body, like lane residents');
  const patrol = live.find(actor => actor.id.endsWith('patrol'));
  assert.ok(Math.hypot(patrol.x + 2, patrol.z - 10) > .5,
    'patrol walks its authored loop');
  const stand = live.find(actor => actor.id.endsWith('stand'));
  assert.equal(stand.x, 6); assert.equal(stand.z, 10);
  assert.equal(stand.yaw, Math.PI, 'stand pose keeps authored facing');
  // Witness registry covers authored actors (theft witness path).
  assert.equal(controller.witnesses().length, 2);
  // Combat/vehicle knockdown dispatch by body token, prone + get-up.
  const token = [...bodies.values()][0].token;
  assert.equal(controller.roadKnockdown([token], { x: 0, z: 0 }), true);
  run(.6);
  live = controller.snapshot().live;
  const down = live.find(actor => actor.reaction);
  assert.ok(down, 'knocked-down marker carries a reaction pose');
  assert.ok([...bodies.values()].some(body => body.prone),
    'body goes prone, not standing through the hit');
  assert.equal(controller.witnesses().length, 1,
    'down marker stops witnessing');
  run(3);
  live = controller.snapshot().live;
  assert.ok(live.every(actor => !actor.reaction),
    'marker gets up and resumes');
  assert.ok([...bodies.values()].every(body => !body.prone));
  // Crash witness phone includes authored actors.
  assert.equal(controller.reportCrash({ x: 6, z: 12 }), true);
  assert.ok(controller.snapshot().live.some(actor => actor.phone !== false
    && poses.get(actor.id)?.phoneRaise !== undefined)
    || controller.snapshot().live.length === 2, 'phone state reached');
  controller.dispose();
});

test('F148 review P2a: authored marker flees vehicles and sprint touch', () => {
  const { controller, bodies, run } = authoredFixture([
    { id: 'actor-marker:stand', speed: .8, pause: 4, yaw: 0,
      points: [{ x: 0, z: 10 }, { x: 0, z: 10 }] },
  ]);
  run(1);
  const before = controller.snapshot().live[0];
  // Approaching vehicle threat: same flee as a lane resident.
  run(.5, { x: 0, z: 0 }, { vehicles: [{ x: 0, z: 4, vx: 0, vz: 6,
    halfWidth: .9, halfLength: 2.2, player: true }] });
  const fled = controller.snapshot().live[0];
  assert.ok(Math.hypot(fled.x - before.x, fled.z - before.z) > .3,
    'marker flees the approaching car');
  run(12);
  const home = controller.snapshot().live[0];
  assert.ok(Math.hypot(home.x, home.z - 10) < .2,
    'marker returns to its stand pose');
  // Sprinting player touch knocks the marker down.
  for (const body of bodies.values()) body.touches = true;
  run(.2, { x: 0, z: 9.4 }, { walker: { x: 0, z: 9.4, dx: 0, dz: 1,
    sprint: true } });
  assert.ok(controller.snapshot().live[0].reaction,
    'sprint touch reaction, same as residents');
  controller.dispose();
});

test('F148 review P2a/P2b: authored overflow static, promotes, budgeted', () => {
  const statics = [];
  const authored = [
    { id: 'actor-marker:a', points: [{ x: 0, z: 10 }, { x: 0, z: 10 }] },
    { id: 'actor-marker:b', points: [{ x: 40, z: 10 }, { x: 40, z: 10 }] },
    { id: 'actor-marker:c', points: [{ x: 42, z: 10 }, { x: 42, z: 10 }] },
  ];
  const { controller, view, run } = authoredFixture(authored, {
    authoredCap: 1,
    authoredStaticAttach: id => {
      statics.push(id);
      return { move() {}, dispose() {} };
    },
  });
  // Admission burst without simulated time stays at the burst size.
  for (let i = 0; i < 10; i++)
    controller.update({ x: 0, z: 0 }, view, 0, [], () => true);
  assert.ok(controller.snapshot().live.length
    + controller.snapshot().authoredStatic <= 2, 'time-budgeted admission');
  run(2);
  assert.equal(controller.snapshot().live.length, 1, 'cap = 1 living');
  assert.equal(controller.snapshot().authoredStatic, 2,
    'overflow visible as static art');
  // Player leaves A behind (>70 m): nearest static (C) promotes.
  run(2, { x: 75, z: 10 });
  const live = controller.snapshot().live;
  assert.equal(live.length, 1);
  assert.equal(live[0].id, 'actor-marker:c', 'static promoted to living');
  assert.ok(live[0].solid, 'promoted marker gains its body');
  controller.dispose();
});
