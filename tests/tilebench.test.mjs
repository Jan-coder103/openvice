import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE_BENCH_CONTROL_RUN, TILE_BENCH_ROUTE_STEPS, TILE_BENCH_RUNS, TILE_BENCH_SIZES,
  parseTileBenchRun, tileBenchIsControl, tileBenchLabel, tileBenchMovement,
  tileBenchSize, tileBenchSummaryLine, tileBudgetForSize, tileWorkForSize,
} from '../src/profiling/tilebench.ts';
import { createFrameProfiler } from '../src/profiling/index.ts';
import { createPropSites, wantsProp } from '../src/world/props.ts';
import { createStreetLightSites } from '../src/world/street-lights.ts';
import { ISLAND_SPAWN } from '../src/world/island.ts';

test('tilebench runs 20/40/60 m, a 20 m control, then 10 m and 80 m extremes', () => {
  assert.deepEqual([...TILE_BENCH_SIZES], [20, 40, 60, 20, 10, 80]);
  assert.equal(TILE_BENCH_RUNS, 6);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(tileBenchSize), [20, 40, 60, 20, 10, 80]);
  assert.equal(parseTileBenchRun('5'), 5);
  assert.equal(parseTileBenchRun(null), 0);
  assert.equal(parseTileBenchRun('6'), 0);
  assert.equal(parseTileBenchRun('x'), 0);
  // The two 20 m runs must stay distinguishable in JSON and summary.
  assert.equal(TILE_BENCH_CONTROL_RUN, 3);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(tileBenchIsControl),
    [false, false, false, true, false, false]);
  assert.equal(tileBenchLabel(0), 'run 1 (20 m)');
  assert.equal(tileBenchLabel(3), 'run 4 (20 m, control)');
  assert.equal(tileBenchLabel(5), 'run 6 (80 m)');
});

test('resident budget and load batching scale with tile area', () => {
  // Same resident world area in every run: 64x20 m, 16x40 m and 256x10 m
  // tiles; the 60 m and 80 m budgets keep a floor above the area-scaled
  // 8 and 4 (see below).
  assert.deepEqual(TILE_BENCH_SIZES.map(size => tileBudgetForSize(size)),
    [64, 16, 12, 64, 256, 12]);
  assert.deepEqual(TILE_BENCH_SIZES.map(size => tileWorkForSize(size)),
    [4, 1, 1, 4, 16, 1]);
  assert.equal(tileBudgetForSize(20), 64);
  assert.throws(() => tileBudgetForSize(0));
});

test('every run budget covers the protected relevance footprint on the route', () => {
  // Regression: on the owner phone the 60 m run failed with "Scene
  // unavailable" because protected tiles alone (interactive props within
  // 60 m of the player, padded by 9 m in main relevance) span 9 tiles of
  // 60 m at spawn, above the area-scaled budget of 8, and the streamer
  // rejects relevance above its budget.
  const dummy = id => ({ id, collider: { halfExtents: [0.3, 2, 0.3] } });
  const sites = [...createPropSites('island-v1', dummy), ...createStreetLightSites(dummy)];
  for (const size of new Set(TILE_BENCH_SIZES)) {
    const tilesIn = bounds => {
      const tiles = new Set();
      for (let x = Math.floor(bounds.min.x / size); x * size < bounds.max.x; x++)
        for (let z = Math.floor(bounds.min.z / size); z * size < bounds.max.z; z++)
          tiles.add(`${x},${z}`);
      return tiles;
    };
    let maxProtected = 0;
    let maxWanted = 0;
    for (let step = 0; step <= TILE_BENCH_ROUTE_STEPS; step += 5) {
      const player = { x: ISLAND_SPAWN.x + step * 0.13, z: ISLAND_SPAWN.z };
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
      const wanted = new Set([...protectedTiles, ...tilesIn({
        min: { x: view.min.x - 2, z: view.min.z - 2 },
        max: { x: view.max.x + 2, z: view.max.z + 2 },
      })]);
      maxProtected = Math.max(maxProtected, protectedTiles.size);
      maxWanted = Math.max(maxWanted, wanted.size);
    }
    assert.ok(maxProtected <= tileBudgetForSize(size),
      `${size} m protected ${maxProtected} exceeds budget ${tileBudgetForSize(size)}`);
    assert.ok(maxWanted <= tileBudgetForSize(size),
      `${size} m wanted ${maxWanted} exceeds budget ${tileBudgetForSize(size)}`);
  }
});

test('tilebench route is a deterministic 10 s sprint', () => {
  assert.equal(TILE_BENCH_ROUTE_STEPS, 600);
  for (const step of [0, 1, 300, 599]) {
    assert.deepEqual(tileBenchMovement(step), {
      moveUp: false, moveDown: false, moveLeft: false, moveRight: true, sprint: true,
    });
  }
  assert.equal(tileBenchMovement(600).moveRight, false);
  assert.equal(tileBenchMovement(-1).sprint, false);
});

test('tilebench profiler warms up, measures the route and reports tile counters', () => {
  let now = 0;
  const profiler = createFrameProfiler('tilebench', () => now);
  const tick = (time, samples = 0, loads = 10, resident = 30) => {
    now = time;
    profiler.startFrame();
    const movement = Array.from({ length: samples }, () => profiler.getMovement());
    profiler.measure('streaming', () => { now += 1; });
    profiler.measure('simulation', () => { now += 2; });
    profiler.measure('render', () => { now += 3; });
    profiler.endFrame({
      backend: 'webgpu', width: 900, height: 480, pixelRatio: 2, qualityTier: 'high',
      steps: 2, backlogSeconds: 0, tileLoads: loads, residentTiles: resident,
    });
    return movement;
  };
  assert.equal(tick(0, 1)[0].moveRight, false);
  assert.equal(profiler.phase(), 'warmup');
  for (let i = 0; i < TILE_BENCH_ROUTE_STEPS / 2; i++) {
    tick(1800 + i * 33, 2, 10 + i, 30 + (i % 5));
  }
  assert.equal(profiler.phase(), 'complete');
  const report = profiler.report();
  assert.equal(report.mode, 'tile-size-route-v1');
  assert.equal(report.routeSteps, 600);
  assert.equal(report.tileLoads, 299);
  assert.equal(report.residentTilesMax, 34);
  assert.equal(report.cpuSystemsMs.streaming.mean, 1);
  assert.equal(profiler.getMovement(), null);
});

test('summary line is readable without the JSON download', () => {
  const line = tileBenchSummaryLine({
    tileBenchRun: 1, tileSize: 40, observedFps: 59.9,
    intervalsMs: { p95: 16.8, p99: 17.1, max: 25.5 },
    streamingMeanMs: 0.412, tileLoads: 23, residentTilesMax: 16,
  });
  assert.match(line, /run 2 \(40 m\): 59\.9 FPS, p95 16\.80 ms, p99 17\.10 ms, max 25\.50 ms/);
  assert.match(line, /23 tile loads, up to 16 resident/);
});

test('control summary line is labelled as the control run', () => {
  const line = tileBenchSummaryLine({
    tileBenchRun: 3, tileSize: 20, observedFps: 60,
    intervalsMs: { p95: 17.1, p99: 17.5, max: 17.9 },
    streamingMeanMs: 0.436, tileLoads: 15, residentTilesMax: 35,
  });
  assert.match(line, /^run 4 \(20 m, control\): 60\.0 FPS/);
});
