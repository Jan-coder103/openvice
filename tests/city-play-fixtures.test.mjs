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
