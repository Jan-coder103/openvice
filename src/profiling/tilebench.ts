/**
 * F097: automatic tile-size comparison. Six back-to-back runs stream the
 * same island over the same scripted route: 20 m, 40 m and 60 m tile edges
 * (one tile covering what 1x1, 2x2 and 3x3 tiles cover today), then 20 m
 * again as a control run against cache/order effects (later runs benefit
 * from warm shader and asset caches, so run 4 shows whether 20 m catches
 * up), and finally the 10 m and 80 m extremes. The owner measures on the
 * target phone and laptop whether larger tiles smooth out streaming
 * spikes or make each load heavier.
 */
export const TILE_BENCH_SIZES = [20, 40, 60, 20, 10, 80] as const;
export const TILE_BENCH_RUNS = TILE_BENCH_SIZES.length;
/** Fixed-step route length: 600 steps at 60 Hz is the 10 s measurement. */
export const TILE_BENCH_ROUTE_STEPS = 600;
/** Longer than the benchmark warm-up so traffic and residents populate. */
export const TILE_BENCH_WARMUP_MS = 5000;
/** Reference budget at the 20 m baseline edge; ordinary play now defaults
 * to 40 m (D-137), which scales to a budget of 16 through this formula. */
export const TILE_BENCH_BASE_BUDGET = 64;
export const TILE_BENCH_BASE_SIZE = 20;

/** Run index from the URL; anything unknown starts the sequence at run 1. */
export function parseTileBenchRun(value: string | null): number {
  const run = Number(value);
  return Number.isInteger(run) && run >= 0 && run < TILE_BENCH_RUNS ? run : 0;
}

export function tileBenchSize(run: number): number {
  return TILE_BENCH_SIZES[parseTileBenchRun(String(run))]!;
}

/** Run 4 repeats the 20 m baseline with warm caches (order-effect control). */
export const TILE_BENCH_CONTROL_RUN = 3;
export function tileBenchIsControl(run: number): boolean {
  return parseTileBenchRun(String(run)) === TILE_BENCH_CONTROL_RUN;
}

/** Unambiguous per-run label, so the two 20 m runs stay distinguishable. */
export function tileBenchLabel(run: number): string {
  const index = parseTileBenchRun(String(run));
  return `run ${index + 1} (${tileBenchSize(index)} m${tileBenchIsControl(index) ? ', control' : ''})`;
}

/**
 * Fair comparison: the resident budget scales with tile area, so every run
 * may keep roughly the same world area resident (64 tiles of 20 m, 16 of
 * 40 m) instead of the larger tiles simply holding more world. The floor
 * covers tile quantization of the fixed relevance footprint: protected
 * tiles (interactive props within 60 m of the player, each padded by 9 m)
 * span 9 tiles of 60 m at spawn no matter how the area budget scales, and
 * the streamer rejects relevance above the budget, which failed the 60 m
 * run on the owner phone. Twelve leaves headroom for shadow casters on top
 * of the protected set and also covers the 80 m extreme (6 protected/wanted
 * tiles along the route); at the 10 m extreme the area-scaled budget is 256
 * tiles against 94 wanted. The extra resident area at 60/80 m is
 * quantization overhead, reported via peak residency in the run JSON.
 */
export const TILE_BENCH_BUDGET_FLOOR = 12;
export function tileBudgetForSize(size: number, baseBudget = TILE_BENCH_BASE_BUDGET,
  baseSize = TILE_BENCH_BASE_SIZE): number {
  if (!Number.isFinite(size) || size <= 0) throw new Error('Invalid tile size.');
  return Math.max(TILE_BENCH_BUDGET_FLOOR, Math.ceil(baseBudget * (baseSize / size) ** 2));
}

/**
 * Loads started per streaming update, scaled the same way: one 60 m tile
 * builds about nine times the geometry of a 20 m tile, so starting four of
 * them in one update would not be the same work budget. The extremes give
 * 16 loads per update at 10 m (quarter-area tiles) and 1 at 80 m.
 */
export function tileWorkForSize(size: number, baseWork = 4, baseSize = TILE_BENCH_BASE_SIZE): number {
  if (!Number.isFinite(size) || size <= 0) throw new Error('Invalid tile size.');
  return Math.max(1, Math.round(baseWork * (baseSize / size) ** 2));
}

export interface TileBenchMovement {
  readonly moveUp: boolean;
  readonly moveDown: boolean;
  readonly moveLeft: boolean;
  readonly moveRight: boolean;
  readonly sprint: boolean;
}

const idle: TileBenchMovement = Object.freeze({
  moveUp: false, moveDown: false, moveLeft: false, moveRight: false, sprint: false,
});
const sprintEast: TileBenchMovement = Object.freeze({ ...idle, moveRight: true, sprint: true });

/**
 * The measured route: a 10 s sprint east from the island spawn. At sprint
 * speed that crosses several 20 m seams, fewer 40 m seams and about one
 * 60 m seam, which is exactly the load pattern being compared. Houses and
 * scenery, parked cars, traffic with signals and residents are enabled so
 * the runs carry real gameplay load; their spawns are authored/seeded, the
 * time of day is fixed reference lighting and weather stays off. Police,
 * combat, economy, wildlife, ambient scenes and interiors stay off, and
 * the older benchmark keeps its traffic-free route. The sprint starts on
 * the spine road and crosses built-up blocks eastward; traffic spawns off
 * view at least 34 m away and residents at least 13 m away, so neither
 * blocks the scripted route, though exact actor timing can vary slightly
 * with tile-load readiness — part of the streaming load being measured.
 */
export function tileBenchMovement(step: number): TileBenchMovement {
  return step >= 0 && step < TILE_BENCH_ROUTE_STEPS ? sprintEast : idle;
}

export interface TileBenchRunSummary {
  readonly tileBenchRun: number;
  readonly tileSize: number;
  readonly observedFps: number | null;
  readonly intervalsMs: { readonly p95: number; readonly p99: number; readonly max: number } | null;
  readonly streamingMeanMs: number | null;
  readonly tileLoads: number | null;
  readonly residentTilesMax: number | null;
}

/** One readable line per run for the on-screen summary on the phone. */
export function tileBenchSummaryLine(run: TileBenchRunSummary): string {
  const fps = run.observedFps === null ? 'n/a' : run.observedFps.toFixed(1);
  const p95 = run.intervalsMs === null ? 'n/a' : run.intervalsMs.p95.toFixed(2);
  const p99 = run.intervalsMs === null ? 'n/a' : run.intervalsMs.p99.toFixed(2);
  const max = run.intervalsMs === null ? 'n/a' : run.intervalsMs.max.toFixed(2);
  const streaming = run.streamingMeanMs === null ? 'n/a' : run.streamingMeanMs.toFixed(3);
  const loads = run.tileLoads === null ? 'n/a' : String(run.tileLoads);
  const resident = run.residentTilesMax === null ? 'n/a' : String(run.residentTilesMax);
  return `${tileBenchLabel(run.tileBenchRun)}: ${fps} FPS, p95 ${p95} ms, p99 ${p99} ms, max ${max} ms, `
    + `streaming mean ${streaming} ms, ${loads} tile loads, up to ${resident} resident`;
}
