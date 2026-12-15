import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE_BENCH_ROUTE_STEPS, TILE_BENCH_SIZES, parseTileBenchRun, tileBenchMovement,
  tileBenchSize, tileBenchSummaryLine, tileBudgetForSize, tileWorkForSize,
} from '../src/profiling/tilebench.ts';
import { createFrameProfiler } from '../src/profiling/index.ts';

test('tilebench runs 20 m, 40 m and 60 m tiles in order', () => {
  assert.deepEqual([...TILE_BENCH_SIZES], [20, 40, 60]);
  assert.deepEqual([0, 1, 2].map(tileBenchSize), [20, 40, 60]);
  assert.equal(parseTileBenchRun('2'), 2);
  assert.equal(parseTileBenchRun(null), 0);
  assert.equal(parseTileBenchRun('9'), 0);
  assert.equal(parseTileBenchRun('x'), 0);
});

test('resident budget and load batching scale with tile area', () => {
  // Same resident world area in every run: 64x20 m, 16x40 m, 8x60 m tiles.
  assert.deepEqual(TILE_BENCH_SIZES.map(size => tileBudgetForSize(size)), [64, 16, 8]);
  assert.deepEqual(TILE_BENCH_SIZES.map(size => tileWorkForSize(size)), [4, 1, 1]);
  assert.equal(tileBudgetForSize(20), 64);
  assert.throws(() => tileBudgetForSize(0));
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
    tileSize: 40, observedFps: 59.9,
    intervalsMs: { p95: 16.8, p99: 17.1, max: 25.5 },
    streamingMeanMs: 0.412, tileLoads: 23, residentTilesMax: 16,
  });
  assert.match(line, /40 m tiles: 59\.9 FPS, p95 16\.80 ms, p99 17\.10 ms, max 25\.50 ms/);
  assert.match(line, /23 tile loads, up to 16 resident/);
});
