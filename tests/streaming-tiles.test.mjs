import test from 'node:test';
import assert from 'node:assert/strict';
import { createPropSites, wantsProp } from '../src/world/props.ts';
import { createStreetLightSites } from '../src/world/street-lights.ts';
import { ISLAND_PLACEMENT_GRID_SIZE, ISLAND_SPAWN, ISLAND_TILE_SIZE } from '../src/world/island.ts';
import { createLaneGraph } from '../src/traffic/lanes.ts';
import { createTrafficCandidates, TRAFFIC_CAP } from '../src/traffic/traffic.ts';
import { getResidentPaths, sampleResident, RESIDENT_CAP, RESIDENT_RADIUS } from '../src/pedestrians/index.ts';

test('ordinary play defaults to 40 m streaming tiles on the 20 m placement grid', () => {
  // D-137: adopted after owner measurements; placement grids stay authored.
  assert.equal(ISLAND_TILE_SIZE, 40);
  assert.equal(ISLAND_PLACEMENT_GRID_SIZE, 20);
});

test('the 40 m resident budget covers the protected relevance footprint', () => {
  // Regression: the streamer rejects relevance above its budget, which
  // failed a 60 m tilebench run on the owner phone with "Scene
  // unavailable". The adopted 40 m default budget of 16 must cover the
  // protected footprint (interactive props within 60 m of the player,
  // padded by 9 m in main relevance) everywhere ordinary play goes.
  const dummy = id => ({ id, collider: { halfExtents: [0.3, 2, 0.3] } });
  const sites = [...createPropSites('island-v1', dummy), ...createStreetLightSites(dummy)];
  // Traffic and residents add
  // protected tiles (traffic footprint 5.5 m, resident radius) on top of the
  // props. Model a full house: up to TRAFFIC_CAP nearest eligible spawn
  // candidates (34-80 m ring) and RESIDENT_CAP nearest resident path points
  // (13-65 m ring, distinct paths) at every route position.
  const selectTraffic = createTrafficCandidates(createLaneGraph().lanes);
  const residentPoints = getResidentPaths().map(path => {
    const points = [];
    for (let progress = 0; progress <= path.length; progress += 4) {
      points.push(sampleResident(path, progress, 1));
    }
    return points;
  });
  for (const size of [ISLAND_TILE_SIZE]) {
    const tilesIn = bounds => {
      const tiles = new Set();
      for (let x = Math.floor(bounds.min.x / size); x * size < bounds.max.x; x++)
        for (let z = Math.floor(bounds.min.z / size); z * size < bounds.max.z; z++)
          tiles.add(`${x},${z}`);
      return tiles;
    };
    let maxProtected = 0;
    let maxWanted = 0;
    let maxRetained = 0;
    // Route positions plus dense ordinary-play spots (downtown civic
    // square, harbor, east rural road) so the adopted 40 m default budget
    // is checked where traffic, residents and props pile up, not only on
    // the sprint route.
    const positions = [];
    for (let step = 0; step <= 600; step += 5)
      positions.push({ x: ISLAND_SPAWN.x + step * 0.13, z: ISLAND_SPAWN.z });
    positions.push({ x: 1184, z: -145 }, { x: 1184, z: -88 },
      { x: 313.5, z: -220 }, { x: 686, z: -197 }, { x: 260, z: 40 });
    for (const player of positions) {
      // Phone-landscape ground footprint of the walking camera.
      const view = { min: { x: player.x - 35.6, z: player.z - 25.1 },
        max: { x: player.x + 35.6, z: player.z + 8.8 } };
      const protectedTiles = new Set();
      for (const site of sites) {
        if (!wantsProp(player, site.position, view)) continue;
        for (const tile of tilesIn({ min: { x: site.position.x - 9, z: site.position.z - 9 },
          max: { x: site.position.x + 9, z: site.position.z + 9 } })) protectedTiles.add(tile);
      }
      protectedTiles.add(`${Math.floor(player.x / size)},${Math.floor(player.z / size)}`);
      for (const car of selectTraffic(player, view, TRAFFIC_CAP, () => true)) {
        for (const tile of tilesIn({ min: { x: car.x - 5.5, z: car.z - 5.5 },
          max: { x: car.x + 5.5, z: car.z + 5.5 } })) protectedTiles.add(tile);
      }
      const residents = [];
      for (const points of residentPoints) {
        let best = null;
        for (const point of points) {
          const d = Math.hypot(point.x - player.x, point.z - player.z);
          if (d >= 13 && d <= 65 && (!best || d < best.d)) best = { point, d };
        }
        if (best) residents.push(best);
      }
      residents.sort((a, b) => a.d - b.d);
      for (const { point } of residents.slice(0, RESIDENT_CAP)) {
        for (const tile of tilesIn({
          min: { x: point.x - RESIDENT_RADIUS, z: point.z - RESIDENT_RADIUS },
          max: { x: point.x + RESIDENT_RADIUS, z: point.z + RESIDENT_RADIUS },
        })) protectedTiles.add(tile);
      }
      const wanted = new Set([...protectedTiles, ...tilesIn({
        min: { x: view.min.x - 2, z: view.min.z - 2 },
        max: { x: view.max.x + 2, z: view.max.z + 2 },
      })]);
      const retained = new Set([...wanted, ...tilesIn({
        min: { x: view.min.x - 4, z: view.min.z - 4 },
        max: { x: view.max.x + 4, z: view.max.z + 4 },
      })]);
      maxProtected = Math.max(maxProtected, protectedTiles.size);
      maxWanted = Math.max(maxWanted, wanted.size);
      maxRetained = Math.max(maxRetained, retained.size);
    }
    assert.ok(maxProtected <= 16,
      `${size} m protected ${maxProtected} exceeds budget ${16}`);
    assert.ok(maxWanted <= 16,
      `${size} m wanted ${maxWanted} exceeds budget ${16}`);
    assert.ok(maxRetained <= 16,
      `${size} m retained ${maxRetained} exceeds budget ${16}`);
  }
});

