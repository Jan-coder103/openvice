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

test('dense 40 m streaming keeps complete collision footprints within 16 tiles', () => {
  const size = ISLAND_TILE_SIZE, budget = 16;
  const context = createWorldContext({ id: 'island', revision: 1, seed: 'island-v1', tileSize: size });
  const dummy = id => ({ id, collider: { halfExtents: [0.3, 2, 0.3] } });
  const sites = [...createPropSites('island-v1', dummy), ...createStreetLightSites(dummy)];
  const selectTraffic = createTrafficCandidates(createLaneGraph().lanes);
  const residentPoints = getResidentPaths().map(path => {
    const points = [];
    for (let progress = 0; progress <= path.length; progress += 4) {
      points.push(sampleResident(path, progress, 1));
    }
    return points;
  });
  const tilesIn = bounds => {
    const tiles = [];
    for (let x = Math.floor(bounds.min.x / size); x * size < bounds.max.x; x++)
      for (let z = Math.floor(bounds.min.z / size); z * size < bounds.max.z; z++)
        tiles.push(context.getTile({ x, z }));
    return tiles;
  };
  const ids = tiles => new Set(tiles.map(tile => tile.id));
  const footprint = (point, radius) => ({ point, tiles: tilesIn({
    min: { x: point.x - radius, z: point.z - radius },
    max: { x: point.x + radius, z: point.z + radius },
  }) });
  // Saturate each route position with nearby prop, traffic and resident
  // candidates. The raw union is deliberately not the runtime request;
  // it exercises budget pressure before whole actors are deferred.
  const positions = [];
  for (let step = 0; step <= 600; step += 5)
    positions.push({ x: ISLAND_SPAWN.x + step * 0.13, z: ISLAND_SPAWN.z });
  positions.push({ x: 1184, z: -145 }, { x: 1184, z: -88 },
    { x: 313.5, z: -220 }, { x: 686, z: -197 }, { x: 260, z: 40 });
  let sawDeferral = false;
  try {
    for (const player of positions) {
      const view = { min: { x: player.x - 35.6, z: player.z - 25.1 },
        max: { x: player.x + 35.6, z: player.z + 8.8 } };
      const expanded = padding => tilesIn({
        min: { x: view.min.x - padding, z: view.min.z - padding },
        max: { x: view.max.x + padding, z: view.max.z + padding },
      });
      const distance = point => Math.hypot(point.x - player.x, point.z - player.z);
      const inView = p => p.x >= view.min.x && p.x <= view.max.x && p.z >= view.min.z && p.z <= view.max.z;
      const playerTile = context.getTileAt(player);
      const candidates = [
        ...sites.filter(site => wantsProp(player, site.position, view)).map(site => footprint(site.position, 9)),
        ...selectTraffic(player, view, TRAFFIC_CAP, () => true).map(car => footprint(car, 5.5)),
      ];
      const residents = [];
      for (const points of residentPoints) {
        let best = null;
        for (const point of points) {
          const d = distance(point);
          if (d >= 13 && d <= 65 && (!best || d < best.d)) best = { point, d };
        }
        if (best) residents.push(best);
      }
      residents.sort((a, b) => a.d - b.d);
      candidates.push(...residents.slice(0, RESIDENT_CAP).map(({ point }) => footprint(point, RESIDENT_RADIUS)));
      candidates.sort((a,b) => Number(inView(b.point)) - Number(inView(a.point))
        || distance(a.point) - distance(b.point));

      const { tiles: protectedTiles, deferred } = fitCollisionFootprints([playerTile], candidates, budget);
      const deferredSet = new Set(deferred);
      const accepted = candidates.filter(actor => !deferredSet.has(actor));
      const protectedIds = ids(protectedTiles);
      assert.deepEqual(protectedIds, ids([playerTile, ...accepted.flatMap(actor => actor.tiles)]));
      for (const actor of deferred)
        assert.ok(ids([...protectedTiles, ...actor.tiles]).size > budget, 'defer only overflowing footprints');
      if (ids([playerTile, ...candidates.flatMap(actor => actor.tiles)]).size > budget) {
        assert.ok(deferred.length > 0, 'raw overflow must defer at least one whole footprint');
        sawDeferral = true;
      }

      const capped = capTileRelevance({
        protected: protectedTiles, wanted: expanded(2), retained: expanded(4),
      }, budget, player);
      const wantedIds = ids(capped.wanted), retainedIds = ids(capped.retained);
      assert.ok(capped.protected.length <= budget && capped.wanted.length <= budget && capped.retained.length <= budget);
      assert.deepEqual(capped.protected, protectedTiles);
      assert.ok(protectedIds.has(playerTile.id));
      for (const id of protectedIds) assert.ok(wantedIds.has(id));
      for (const id of wantedIds) assert.ok(retainedIds.has(id));
    }
    assert.ok(sawDeferral, 'dense route must exercise an overflowing raw footprint');
  } finally { context.dispose(); }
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
