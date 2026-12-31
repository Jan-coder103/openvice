import test from 'node:test';
import assert from 'node:assert/strict';
import { brakeLampIntensity, derivedBraking, vehicleLightKind } from '../src/rendering/night-lights.ts';

test('F078 lamps cover cars and the sport bike, not the boat or plane', () => {
  assert.equal(vehicleLightKind('family-minivan-924de0'), 'car');
  assert.equal(vehicleLightKind('suburban-pickup-truck-d15ea2'), 'car');
  assert.equal(vehicleLightKind('boxy-delivery-van-a3ceae'), 'car');
  assert.equal(vehicleLightKind('police-cruiser-a2d25e'), 'car');
  assert.equal(vehicleLightKind('codex-sport-motorbike'), 'bike');
  assert.equal(vehicleLightKind('fishing-boat'), 'none');
  assert.equal(vehicleLightKind('seaplane'), 'none');
});

test('F078 brake lamps brighten under braking, traffic braking derives from deceleration', () => {
  assert.ok(brakeLampIntensity(true) > brakeLampIntensity(false) * 2);
  assert.equal(derivedBraking(9, 6, 1), true);
  assert.equal(derivedBraking(9, 8.6, 1), false);
  assert.equal(derivedBraking(0.5, 0, 1), false);
  assert.equal(derivedBraking(9, 6, 0), false);
});

test('F078 real dynamic lights are hard-capped per quality tier', async () => {
  const { lightBudget } = await import('../src/rendering/night-lights.ts');
  assert.deepEqual(lightBudget('high'), { spots: 5, brakePoints: 4, lampPoints: 4 });
  assert.deepEqual(lightBudget('balanced'), { spots: 3, brakePoints: 2, lampPoints: 2 });
  assert.deepEqual(lightBudget('low'), { spots: 0, brakePoints: 0, lampPoints: 0 });
});

test('F147 lamp pose: base disc, socket head/light, original parity, short path light', async () => {
  const { lampSitePose } = await import('../src/rendering/night-lights.ts');
  // Original street light at grade keeps disc/head/light heights.
  const original = lampSitePose([10, .03, 20]);
  assert.deepEqual(original.disc, [10, .1, 20]);
  assert.deepEqual(original.head, [10, 5.78, 20]);
  assert.ok(Math.abs(original.light[1] - 5.63) < 1e-9);
  assert.ok(Math.abs(original.discRadius - 10.925) < 1e-9);
  // City cobra head on raised terrain: disc on the support, head at
  // the arm socket, never base+0.92*height plus another 5.75 m.
  const cobra = lampSitePose([0, 10, 0], [1.35, 7.7, 0]);
  assert.deepEqual(cobra.disc, [0, 10.07, 0]);
  assert.deepEqual(cobra.head, [1.35, 17.7, 0]);
  assert.deepEqual(cobra.light, [1.35, 17.55, 0]);
  // Short path light pools low and small.
  const path = lampSitePose([0, 10, 0], [0, 2.95, 0]);
  assert.ok(path.head[1] < 13 && path.discRadius <= 5.7);
});

test('F147 city lamp fixtures are exact models with yawed/scaled sockets', async () => {
  const { readFile } = await import('node:fs/promises');
  const { createAssetRegistry } = await import('../src/assets/index.ts');
  const { createEditorCatalog } = await import('../src/assets/catalog.ts');
  const { createCity, cityTilesPerSide } = await import('../src/editor/city.ts');
  const { cityLampSite, CITY_LAMP_HEADS } = await import('../src/editor/city-play-fixtures.ts');
  const manifest = JSON.parse(await readFile(new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
  const catalog = createEditorCatalog(createAssetRegistry(manifest));
  const doc = createCity(512, 'Lamps', 3, 'lamps');
  for (let tz = 0; tz < cityTilesPerSide(doc); tz++)
    for (let tx = 0; tx < cityTilesPerSide(doc); tz++)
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
