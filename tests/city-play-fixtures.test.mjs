import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityTilesPerSide } from '../src/editor/city.ts';
import { cityLampSite, CITY_LAMP_HEADS } from '../src/editor/city-play-fixtures.ts';

const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalog = createEditorCatalog(createAssetRegistry(manifest));

test('F147 city lamp fixtures are exact models with yawed/scaled sockets', () => {
  const doc = createCity(512, 'Lamps', 3, 'lamps');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(10) });
  const place = (assetId, yaw = 0, scale = 1) => ({
    id: assetId, assetId, point: { x: 0, z: 0 }, yaw, scale,
    origin: 'manual', parcelId: null, role: 'static',
  });
  const cobra = cityLampSite(doc, catalog, place('cobra-head-street-light-3e25b8'));
  assert.deepEqual(cobra.base, [0, 10.025, 0]);
  assert.deepEqual(cobra.headOffset, [0, 7.7, 1.35]);
  // Yaw turns the arm; scale lifts the socket.
  const turned = cityLampSite(doc, catalog, place('cobra-head-street-light-3e25b8', Math.PI / 2, 2));
  assert.ok(Math.abs(turned.headOffset[0] - 2.7) < 1e-9);
  assert.ok(Math.abs(turned.headOffset[1] - 15.4) < 1e-9);
  assert.ok(Math.abs(turned.headOffset[2]) < 1e-9);
  const path = cityLampSite(doc, catalog, place('procedural-waterfront-path-light'));
  assert.equal(path.headOffset[1], 2.95);
  // No substring inference: traffic light / lighthouse / bench get none.
  assert.equal(cityLampSite(doc, catalog, place('traffic-light-5e5ae6')), null);
  assert.equal(cityLampSite(doc, catalog, place('park-bench-dc8b62')), null);
  assert.ok(Object.keys(CITY_LAMP_HEADS).length >= 8);
});

test('F147 bench fixtures: exact variants, yaw offset, elevated support, LOS', async () => {
  const { cityBenchSeats, cityBenchLineOfSight } = await import('../src/editor/city-play-fixtures.ts');
  const doc = createCity(512, 'Benches', 3, 'benches');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tx++)
      doc.tiles.push({ tx, tz, surfaces: [2, 256], heights: Array(289).fill(10) });
  const place = (id, assetId, x, z, extra = {}) => ({
    id, assetId, point: { x, z }, yaw: 0, scale: 1,
    origin: 'manual', parcelId: null, role: 'static', ...extra,
  });
  doc.placements.push(
    place('park', 'park-bench-dc8b62', 0, 0),
    place('wood', 'wooden-bench-661da4', 10, 0, { scale: 2 }),
    place('village', 'procedural-village-bench', 20, 0),
    place('civic-n', 'procedural-civic-bench-north', 30, 0),
    place('deck', 'park-bench-dc8b62', 40, 0,
      { authored: { sourceId: 'test', axisScale: [1, 1, 1], baseY: 18 } }),
    place('lamp', 'cobra-head-street-light-3e25b8', 50, 0),
  );
  const seats = cityBenchSeats(doc, catalog,
    (point, preferredY) => preferredY > 15 ? 18 : 10);
  const byId = Object.fromEntries(seats.map(s => [s.id, s]));
  assert.equal(seats.length, 5, 'lamp is not a seat');
  assert.deepEqual([byId.park.y, byId.park.halfLength], [10, .9]);
  assert.ok(Math.abs(byId.park.seatHeight - .475) < 1e-9);
  assert.equal(byId.wood.halfLength, 1.6);
  assert.ok(Math.abs(byId.wood.seatHeight - .925) < 1e-9, 'scaled seat top');
  assert.ok(Math.abs(byId.village.seatHeight - .155) < 1e-9, 'slab at grade');
  assert.equal(byId['civic-n'].yaw, Math.PI, 'north bench faces -Z');
  assert.deepEqual([byId.deck.y, byId.deck.seatHeight], [18, .45],
    'elevated bench seats on its deck support');
  // LOS: wall footprint between player and seat blocks the prompt.
  const wall = { building: true, blocks: true, bottom: 10, top: 14,
    placement: { id: 'wall' },
    corners: [{ x: -1, z: 1 }, { x: 1, z: 1 }, { x: 1, z: 2 }, { x: -1, z: 2 }] };
  const solids = { near: () => [wall] };
  assert.equal(cityBenchLineOfSight(solids, { x: 0, y: 10.9, z: 4 }, byId.park), false);
  assert.equal(cityBenchLineOfSight(solids, { x: 0, y: 10.9, z: -2 }, byId.park), true);
  assert.equal(cityBenchLineOfSight({ near: () => [] }, { x: 0, y: 10.9, z: 4 }, byId.park), true);
});

test('F147 swim environment: bridge, causeway, raised shore, ocean boundary', async () => {
  const { citySwimEnvironment } = await import('../src/editor/city-play-fixtures.ts');
  const water = 2;
  const layer = (y, role) => ({ kind: role, y, role, water: role === 'water' });
  const source = {
    layersAt: point => {
      if (point.x < -50) return [layer(8, 'deck'), layer(water, 'water'), layer(-3, 'bed')];
      if (point.x < 0) return [layer(2.1, 'road')];
      if (point.x < 20) return [layer(3.4, 'ground')];
      if (point.x < 50) return [layer(water, 'water'), layer(-3, 'bed')];
      return [layer(9, 'ground')];
    },
    waterAt: point => point.x < -50 || (point.x >= 20 && point.x < 50)
      ? { level: water, bedY: -3 } : null,
    waterLevelAt: () => water,
    solidsNear: point => point.x >= 20 && point.x < 50
      ? [{ top: 2.2, bounds: { min: { x: 30, z: -2 }, max: { x: 34, z: 2 } } }]
      : [],
    bounds: { min: { x: -256, z: -256 }, max: { x: 256, z: 256 } },
  };
  const swim = citySwimEnvironment(source, () => true);
  assert.equal(swim.isWater({ x: -60, y: 2.35, z: 0 }), true, 'under bridge is water');
  assert.equal(swim.isWater({ x: -60, y: 8.9, z: 0 }), false, 'standing on bridge deck');
  assert.equal(swim.isWater({ x: -10, y: 2.35, z: 0 }), false, 'causeway dam is dry');
  assert.equal(swim.isWater({ x: -10, y: 3, z: 0 }), false, 'standing on causeway');
  assert.equal(swim.isShore({ x: 10, z: 0 }), true, 'raised shore climbs out');
  assert.equal(swim.shoreSupportAt({ x: 10, z: 0 }), 3.4);
  assert.equal(swim.isWater({ x: 40, y: 2.35, z: 0 }), true, 'open water');
  assert.equal(swim.isWater({ x: 32, y: 3.1, z: 0 }), false,
    'standing on a placed pier top is walking');
  assert.equal(swim.isWater({ x: 32, y: 2.35, z: 0 }), true,
    'swimming beside/under the placed pier');
  assert.equal(swim.isShore({ x: 60, z: 0 }), false, 'cliff is no shore exit');
  assert.equal(swim.isWater({ x: 300, y: 2.35, z: 0 }), false,
    'ocean boundary ends the water');
  assert.equal(swim.isReady({ x: 300, z: 0 }), false);
  assert.equal(swim.swimCenterY, 2.35);
});

test('F147 spawn stand search: exact, ring beside a car, all blocked', async () => {
  const { findSpawnStand } = await import('../src/editor/city-play-fixtures.ts');
  const spawn = { x: 0, z: 9 };
  // Exact point clear: no ring search at all.
  let validated = 0;
  const exact = findSpawnStand(spawn, .25,
    () => { validated++; return { ok: true, y: .25 }; },
    point => ({ ...point, y: 1.19 }));
  assert.deepEqual(exact, { stand: { x: 0, y: 1.19, z: 9 }, supportY: .25 });
  assert.equal(validated, 0);
  // Car footprint over the spawn (x -0.1..4.9, z 7.8..10.2): the
  // search shifts beside it within the ring radius.
  const inCar = point => point.x > -.45 && point.x < 5.25
    && point.z > 7.45 && point.z < 10.55;
  const beside = findSpawnStand(spawn, .25,
    point => inCar(point) ? { ok: false } : { ok: true, y: .25 },
    point => inCar(point) ? null : { ...point, y: 1.19 });
  assert.ok(beside, 'stand beside the car');
  assert.equal(inCar(beside.stand), false);
  assert.ok(Math.hypot(beside.stand.x - spawn.x, beside.stand.z - spawn.z) <= 3.2,
    'within ring radius ' + JSON.stringify(beside.stand));
  assert.equal(beside.supportY, .25);
  // Capsule blocked everywhere (traffic car still on the spawn):
  // null, so the caller keeps the pending respawn and retries.
  const blocked = findSpawnStand(spawn, .25,
    () => ({ ok: true, y: .25 }), () => null);
  assert.equal(blocked, null);
  // Document validator rejecting everything also yields null, and
  // the capsule check never runs for a rejected candidate.
  let capsuleCalls = 0;
  const rejected = findSpawnStand(spawn, .25,
    () => ({ ok: false }),
    point => { capsuleCalls++;
      return point.x === spawn.x && point.z === spawn.z
        ? null : { ...point, y: 1.19 }; });
  assert.equal(rejected, null);
  assert.equal(capsuleCalls, 1, 'only the exact capsule probe ran');
});
