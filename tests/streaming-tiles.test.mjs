import test from 'node:test';
import assert from 'node:assert/strict';
import { createPropSites, wantsProp } from '../src/world/props.ts';
import { createStreetLightSites } from '../src/world/street-lights.ts';
import { ISLAND_PLACEMENT_GRID_SIZE, ISLAND_SPAWN, ISLAND_TILE_SIZE } from '../src/world/island.ts';
import { createLaneGraph } from '../src/traffic/lanes.ts';
import { capTileRelevance, createWorldContext, fitCollisionFootprints } from '../src/world/index.ts';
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


test('the wide desktop driving view is capped into the budget, not rejected', () => {
  // Regression (owner laptop, 2026-12-17): desktop fast-driving zoom 70 on a
  // wide window shows roughly 113x50 m of ground (99x99 m AABB at a diagonal
  // heading), and prop prefetch follows that view, so raw relevance reached
  // ~25 tiles against the 16-tile budget and the streamer threw, killing the
  // scene. Budget complete actor footprints first, then cap optional
  // view relevance by distance without changing the protected selection.
  const context = createWorldContext({ id: 'island', revision: 1, seed: 'island-v1', tileSize: ISLAND_TILE_SIZE });
  const dummy = id => ({ id, collider: { halfExtents: [0.3, 2, 0.3] } });
  const sites = [...createPropSites('island-v1', dummy), ...createStreetLightSites(dummy)];
  const size = ISLAND_TILE_SIZE;
  const tilesIn = bounds => {
    const tiles = new Map();
    for (let x = Math.floor(bounds.min.x / size); x * size < bounds.max.x; x++)
      for (let z = Math.floor(bounds.min.z / size); z * size < bounds.max.z; z++) {
        const tile = context.getTile({ x, z });
        tiles.set(tile.id, tile);
      }
    return [...tiles.values()];
  };
  // Desktop fast zoom ground AABB at a 45 degree heading, from the walking
  // camera (fov 30, pitch 55, distance 50) at zoom 70 and 1735x801 aspect.
  const half = 49.4;
  let rawWorst = 0;
  for (let px = 0; px <= 1400; px += 20) for (let pz = -400; pz <= 400; pz += 20) {
    const player = { x: px, z: pz };
    const view = { min: { x: px - half, z: pz - half }, max: { x: px + half, z: pz + half } };
    const playerTile = context.getTileAt(player);
    const candidates = sites.filter(site => wantsProp(player, site.position, view)).map(site => ({
      tiles: tilesIn({ min: { x: site.position.x - 9, z: site.position.z - 9 },
        max: { x: site.position.x + 9, z: site.position.z + 9 } }),
    }));
    const rawProtected = [...new Map([playerTile, ...candidates.flatMap(actor => actor.tiles)]
      .map(tile => [tile.id, tile])).values()];
    const { tiles: protectedTiles } = fitCollisionFootprints([playerTile], candidates, 16);
    const wanted = new Map([...rawProtected,
      ...tilesIn({ min: { x: view.min.x - 2, z: view.min.z - 2 },
        max: { x: view.max.x + 2, z: view.max.z + 2 } })].map(tile => [tile.id, tile]));
    const retained = new Map([...wanted.values(),
      ...tilesIn({ min: { x: view.min.x - 4, z: view.min.z - 4 },
        max: { x: view.max.x + 4, z: view.max.z + 4 } })].map(tile => [tile.id, tile]));
    rawWorst = Math.max(rawWorst, retained.size);
    const capped = capTileRelevance(
      { protected: protectedTiles, wanted: [...wanted.values()], retained: [...retained.values()] },
      16, player);
    assert.ok(capped.protected.length <= 16 && capped.wanted.length <= 16 && capped.retained.length <= 16,
      `capped relevance exceeds budget at ${px},${pz}`);
    assert.deepEqual(capped.protected, protectedTiles);
    assert.ok(capped.wanted.some(tile => tile.id === playerTile.id),
      `player tile dropped at ${px},${pz}`);
  }
  assert.ok(rawWorst > 16, `desktop view should exceed the raw budget, got ${rawWorst}`);
  context.dispose();
});
