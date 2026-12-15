import type { QualityTier } from '../quality/index';
import {
  TILE_BENCH_ROUTE_STEPS, TILE_BENCH_RUNS, TILE_BENCH_WARMUP_MS,
  tileBenchIsControl, tileBenchLabel, tileBenchMovement, tileBenchSize, tileBenchSummaryLine,
} from './tilebench.ts';
/** F013: opt-in real-time profiling of the existing main-world render loop. */
export type ProfileMode = '1' | 'benchmark' | 'tilebench';
type Backend = 'webgpu' | 'webgl2';
type RequestedBackend = 'auto' | 'webgl2';
type System = 'streaming' | 'simulation' | 'render';
type Movement = Readonly<Record<'moveUp' | 'moveDown' | 'moveLeft' | 'moveRight', boolean>>;

export interface ProfileMeasurements {
  readonly backend: Backend;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly qualityTier?: QualityTier;
  /** F041: whether the shadow pass ran, so one build can compare both states. */
  readonly shadows?: boolean;
  readonly drawingBuffer?: { readonly width: number; readonly height: number };
  readonly steps: number;
  readonly backlogSeconds: number;
  /** F097: tile streaming counters, sampled per frame in tilebench mode. */
  readonly tileLoads?: number;
  readonly residentTiles?: number;
}

const idle: Movement = Object.freeze({ moveUp: false, moveDown: false, moveLeft: false, moveRight: false });
const legs = ['moveRight', 'moveDown', 'moveLeft', 'moveUp'] as const;
const movements = legs.map(direction => Object.freeze({ ...idle, [direction]: true }));
const legSteps = 75;
export const BENCHMARK_ROUTE_STEPS = legs.length * legSteps + 60;
const warmupMs = 1800;
const maxProfileMs = 30_000;
const maxFrames = 12_000;
const systems: readonly System[] = ['streaming', 'simulation', 'render'];

export function routeMovement(step: number): Movement {
  return movements[Math.floor(step / legSteps)] ?? idle;
}

const round = (n: number): number => Math.round(n * 1000) / 1000;
export function summarizeMilliseconds(values: readonly number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((sum, dt) => sum + dt, 0) / values.length;
  const percentile = (q: number): number => sorted[Math.ceil(sorted.length * q) - 1] ?? 0;
  return { samples: values.length, mean: round(mean), median: round(percentile(0.5)),
    p95: round(percentile(0.95)), p99: round(percentile(0.99)), max: round(sorted.at(-1) ?? 0) };
}

function sameRenderSettings(a: ProfileMeasurements, b: ProfileMeasurements): boolean {
  return a.width === b.width && a.height === b.height && a.pixelRatio === b.pixelRatio && a.backend === b.backend && a.qualityTier === b.qualityTier
    && a.drawingBuffer?.width === b.drawingBuffer?.width && a.drawingBuffer?.height === b.drawingBuffer?.height
    && a.shadows === b.shadows;
}

interface Frame {
  time: number;
  durations: Record<System, number>;
}

export function createFrameProfiler(mode: ProfileMode, now: () => number) {
  let phase: 'idle' | 'warmup' | 'recording' | 'complete' | 'cancelled' = mode === '1' ? 'idle' : 'warmup';
  let warmupStarted: number | null = null;
  let frame: Frame | null = null;
  let initial: ProfileMeasurements | null = null;
  let prior: number | null = null;
  let routeSteps = 0;
  let simulationSteps = 0;
  let maxBacklog = 0;
  let tileLoadsStart: number | null = null;
  let tileLoadsEnd: number | null = null;
  let residentTilesMax: number | null = null;
  let started = 0;
  let statusReason = '';
  let finishedAt = 0;
  let intervals: number[] = [];
  let totals: number[] = [];
  let durations: Record<System, number[]> = { streaming: [], simulation: [], render: [] };
  const cancel = (reason: string): void => {
    if (phase !== 'warmup' && phase !== 'recording') return;
    frame = null;
    phase = 'cancelled';
    statusReason = reason;
  };
  const record = (time: number): void => {
    initial = null;
    prior = null;
    intervals = [];
    totals = [];
    durations = { streaming: [], simulation: [], render: [] };
    routeSteps = 0;
    simulationSteps = 0;
    maxBacklog = 0;
    tileLoadsStart = null;
    tileLoadsEnd = null;
    residentTilesMax = null;
    started = time;
    phase = 'recording';
    statusReason = '';
  };
  const finish = (time: number): void => {
    frame = null;
    if (intervals.length === 0) { cancel('Too few frames were captured.'); return; }
    finishedAt = time;
    phase = 'complete';
  };
  return {
    phase: () => phase,
    reason: () => statusReason,
    start() { if (mode === '1' && phase !== 'recording') record(now()); },
    stop() { if (mode === '1' && phase === 'recording') finish(now()); },
    cancel,
    startFrame() {
      if (phase !== 'warmup' && phase !== 'recording') return;
      const time = now();
      if (phase === 'warmup') {
        warmupStarted ??= time;
        if (time - warmupStarted < (mode === 'tilebench' ? TILE_BENCH_WARMUP_MS : warmupMs)) return;
        record(time);
      }
      frame = { time, durations: { streaming: 0, simulation: 0, render: 0 } };
    },
    isRecording: () => frame !== null,
    measure<T>(system: System, operation: () => T): T {
      const current = frame;
      if (!current) return operation();
      const before = now();
      try { return operation(); }
      finally { current.durations[system] += now() - before; }
    },
    getMovement(): Movement | null {
      if (mode === '1') return null;
      if (phase === 'warmup') return idle;
      if (phase !== 'recording') return null;
      if (mode === 'tilebench') {
        if (routeSteps >= TILE_BENCH_ROUTE_STEPS) return idle;
        return tileBenchMovement(routeSteps++);
      }
      if (routeSteps >= BENCHMARK_ROUTE_STEPS) return idle;
      return routeMovement(routeSteps++);
    },
    endFrame(measurements: ProfileMeasurements) {
      const current = frame;
      if (!current) return;
      frame = null;
      const time = now();
      initial ??= measurements;
      if (!sameRenderSettings(initial, measurements)) { cancel(initial.qualityTier !== measurements.qualityTier
        ? 'Graphics quality changed; run again at a fixed quality.' : 'Viewport or backend changed; run again at a fixed size.'); return; }
      if (prior !== null && current.time > prior) intervals.push(current.time - prior);
      prior = current.time;
      totals.push(time - current.time);
      for (const system of systems) durations[system].push(current.durations[system]);
      simulationSteps += measurements.steps;
      if (measurements.tileLoads !== undefined) {
        tileLoadsStart ??= measurements.tileLoads;
        tileLoadsEnd = measurements.tileLoads;
      }
      if (measurements.residentTiles !== undefined) {
        residentTilesMax = Math.max(residentTilesMax ?? 0, measurements.residentTiles);
      }
      maxBacklog = Math.max(maxBacklog, measurements.backlogSeconds);
      if (mode === 'benchmark' && routeSteps === BENCHMARK_ROUTE_STEPS) finish(time);
      else if (mode === 'tilebench' && routeSteps === TILE_BENCH_ROUTE_STEPS) finish(time);
      else if (time - started >= maxProfileMs || totals.length >= maxFrames) {
        if (mode !== '1') cancel('The route did not finish within the sampling limit.');
        else finish(time);
      }
    },
    report() {
      if (phase !== 'complete' || !initial) return null;
      const elapsed = intervals.reduce((sum, ms) => sum + ms, 0);
      return {
        mode: mode === 'benchmark' ? 'main-foundation-route-v1' : mode === 'tilebench' ? 'tile-size-route-v1' : 'manual',
        elapsedMs: round(finishedAt - started),
        backend: initial.backend,
        ...(initial.qualityTier ? { qualityTier: initial.qualityTier } : {}),
        ...(initial.shadows !== undefined ? { shadows: initial.shadows } : {}),
        resolution: { cssWidth: initial.width, cssHeight: initial.height, pixelRatio: initial.pixelRatio,
          drawingBuffer: initial.drawingBuffer ?? null },
        intervalsMs: summarizeMilliseconds(intervals),
        observedFps: elapsed > 0 ? round(intervals.length * 1000 / elapsed) : null,
        over60FpsBudget: intervals.filter(ms => ms > 1000 / 60).length,
        over30FpsBudget: intervals.filter(ms => ms > 1000 / 30).length,
        cpuFrameWorkMs: summarizeMilliseconds(totals),
        cpuSystemsMs: { streaming: summarizeMilliseconds(durations.streaming),
          simulation: summarizeMilliseconds(durations.simulation), renderSubmission: summarizeMilliseconds(durations.render) },
        simulationSteps, routeSteps, maxBacklogMs: round(maxBacklog * 1000),
        tileLoads: tileLoadsStart === null || tileLoadsEnd === null ? null : tileLoadsEnd - tileLoadsStart,
        residentTilesMax,
      };
    },
  };
}

type NativeWebGPU = 'api-unavailable' | 'checking' | 'adapter-available' | 'adapter-unavailable' | 'probe-failed';
interface AdapterInfo { vendor?: string; architecture?: string; device?: string; description?: string }
interface NativeGPU { requestAdapter(options: { featureLevel: 'compatibility' }): Promise<{ info?: AdapterInfo } | null> }

export function createProfilingView(options: {
  readonly host: HTMLElement;
  readonly mode: ProfileMode;
  readonly requestedBackend: RequestedBackend;
  readonly getMeasurements: () => ProfileMeasurements;
  /** F097: which tile-size run this page load is (0 to 5). */
  readonly tileBenchRun?: number;
}) {
  const { host, mode, requestedBackend, getMeasurements } = options;
  const tileBenchRun = options.tileBenchRun ?? 0;
  const tileSize = tileBenchSize(tileBenchRun);
  const page = host.ownerDocument;
  const win = page.defaultView;
  if (!win) throw new Error('Profiling needs a browser window.');
  const profiler = createFrameProfiler(mode, () => win.performance.now());
  const panel = page.createElement('section');
  panel.id = 'scene-profiling';
  const heading = page.createElement('h2');
  heading.textContent = mode === 'benchmark' ? 'Main-world benchmark'
    : mode === 'tilebench' ? `Tile-size benchmark, ${tileBenchLabel(tileBenchRun)} of ${TILE_BENCH_RUNS}`
    : 'Scene profiler';
  panel.setAttribute('aria-label', heading.textContent);
  const instructions = page.createElement('p');
  instructions.textContent = mode === 'benchmark'
    ? 'One warm-up and a four-leg walking route. Keep this tab focused and its size fixed.'
    : mode === 'tilebench'
      ? 'Six automatic 10-second sprint runs: 20 m, 40 m, 60 m, 20 m again '
        + 'as a warm-cache control, then the 10 m and 80 m extremes. Houses, '
        + 'traffic and residents are active; weather and time of day are fixed. '
        + 'Keep this tab focused and its size fixed; the page reloads between runs.'
      : 'Record this scene for up to 30 seconds. Render values measure CPU submission, not GPU execution.';
  const hardwareLabel = page.createElement('label');
  hardwareLabel.textContent = 'Hardware / OS notes (optional): ';
  const hardware = page.createElement('input');
  hardware.type = 'text';
  hardware.maxLength = 200;
  hardware.placeholder = 'CPU, GPU, OS';
  hardwareLabel.append(hardware);
  const status = page.createElement('p');
  status.id = 'profiling-status';
  status.role = 'status';
  const button = page.createElement('button');
  button.type = 'button';
  const result = page.createElement('output');
  result.id = 'profiling-result';
  result.hidden = true;
  const download = page.createElement('button');
  download.type = 'button';
  download.textContent = mode === 'tilebench' ? 'Download tile-size JSON' : 'Download benchmark JSON';
  download.hidden = true;
  const links = page.createElement('p');
  for (const [label, backend] of [[mode === 'tilebench' ? 'Restart tile-size runs (automatic backend)' : 'Automatic backend route', 'auto'], ['Forced WebGL 2 route', 'webgl2']] as const) {
    const url = new URL(win.location.href);
    url.searchParams.delete('inspect');
    url.searchParams.delete('smoke');
    url.searchParams.set('profile', mode === 'tilebench' ? 'tilebench' : 'benchmark');
    if (mode === 'tilebench') url.searchParams.set('tileRun', '0');
    if (backend === 'webgl2') url.searchParams.set('backend', backend);
    else url.searchParams.delete('backend');
    const link = page.createElement('a');
    link.href = url.href;
    link.textContent = label;
    links.append(link, ' ');
  }
  panel.append(heading, instructions, links, hardwareLabel, status, button, ' ', download, ' ', result);
  host.after(panel);

  const gpu = (win.navigator as Navigator & { gpu?: NativeGPU }).gpu;
  let webgpu: NativeWebGPU = gpu ? 'checking' : 'api-unavailable';
  let adapterInfo: AdapterInfo | null = null;
  let disposed = false;
  if (gpu) void Promise.resolve().then(() => gpu.requestAdapter({ featureLevel: 'compatibility' })).then(adapter => {
    if (disposed) return;
    webgpu = adapter ? 'adapter-available' : 'adapter-unavailable';
    if (adapter?.info) {
      const { vendor, architecture, device, description } = adapter.info;
      adapterInfo = { vendor: vendor ?? '', architecture: architecture ?? '', device: device ?? '', description: description ?? '' };
    }
  }).catch(() => { if (!disposed) webgpu = 'probe-failed'; });
  const canvas = host.querySelector('canvas');
  let webGLRenderer: string | null = null;
  try {
    if (getMeasurements().backend === 'webgl2') {
      const gl = canvas?.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      if (debug) {
        const label: unknown = gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL);
        if (typeof label === 'string') webGLRenderer = label;
      }
    }
  } catch { /* Context details are optional and can be restricted by the browser. */ }

  const rendererEvidence = !webGLRenderer ? 'not-reported'
    : /swiftshader|llvmpipe|softpipe|swrast|lavapipe|software|basic render driver/i.test(webGLRenderer)
      ? 'software-reported' : 'driver-reported';

  // F097: finished runs survive the reload between tile sizes in
  // sessionStorage; the last run shows and downloads all six together. The
  // key is versioned so stored runs from the earlier three-run sequence
  // cannot mix into a six-run report in the same tab.
  const tileBenchKey = 'openvice-tilebench-v2';
  type SerializedReport = ReturnType<typeof serializeRun>;
  const serializeRun = () => {
    const report = profiler.report();
    if (!report) return null;
    return {
      format: 'openvice-scene-profile-v1',
      ...report,
      ...(mode === 'tilebench' ? { tileSize, tileBenchRun,
        tileBenchLabel: tileBenchLabel(tileBenchRun), tileBenchControl: tileBenchIsControl(tileBenchRun) } : {}),
      requestedBackend,
      nativeWebGPU: report.backend === 'webgpu' ? 'rendered' : webgpu,
      webGPUAdapter: adapterInfo,
      webGLRenderer,
      rendererEvidence,
      userAgent: win.navigator.userAgent,
      logicalProcessors: win.navigator.hardwareConcurrency || null,
      hardwareNote: hardware.value.trim() || null,
    };
  };
  const storedRuns = (): SerializedReport[] => {
    try {
      const parsed: unknown = JSON.parse(win.sessionStorage.getItem(tileBenchKey) ?? '[]');
      return Array.isArray(parsed) ? parsed as SerializedReport[] : [];
    } catch { return []; }
  };
  let tileBenchFinished = false;
  const finishTileBenchRun = (): SerializedReport[] => {
    const current = serializeRun();
    const runs = storedRuns().filter(run => run && run.tileBenchRun !== tileBenchRun);
    if (current) runs.push(current);
    runs.sort((a, b) => (a?.tileBenchRun ?? 0) - (b?.tileBenchRun ?? 0));
    try { win.sessionStorage.setItem(tileBenchKey, JSON.stringify(runs)); } catch { /* summary still shows */ }
    if (!tileBenchFinished && tileBenchRun + 1 < TILE_BENCH_RUNS) {
      tileBenchFinished = true;
      const url = new URL(win.location.href);
      url.searchParams.set('profile', 'tilebench');
      url.searchParams.set('tileRun', String(tileBenchRun + 1));
      status.textContent = `${tileBenchLabel(tileBenchRun)} complete. Loading ${tileBenchLabel(tileBenchRun + 1)}…`;
      win.setTimeout(() => { if (!disposed) win.location.assign(url.href); }, 1200);
    }
    return runs;
  };
  let renderedPhase = '';
  const render = (): void => {
    const phase = profiler.phase();
    if (phase === renderedPhase) return;
    renderedPhase = phase;
    status.dataset.phase = phase;
    const message = { idle: 'Not recording.', warmup: 'Warming up…', recording: 'Recording…',
      complete: 'Recording complete.', cancelled: profiler.reason() }[phase];
    status.textContent = message;
    button.textContent = mode !== '1' ? 'Cancel benchmark' : phase === 'recording' ? 'Stop profiling' : 'Start profiling';
    button.hidden = mode !== '1' && (phase === 'cancelled' || phase === 'complete');
    const report = profiler.report();
    result.hidden = download.hidden = !report;
    if (!report) { result.textContent = ''; return; }
    const rendering = rendererEvidence === 'software-reported' ? 'software renderer reported'
      : report.backend === 'webgpu' ? 'WebGPU adapter used; hardware not verified'
        : rendererEvidence === 'driver-reported' ? 'renderer reported; hardware not verified' : 'renderer not reported';
    if (mode === 'tilebench') {
      const runs = finishTileBenchRun();
      result.textContent = runs.filter(Boolean).map(run => tileBenchSummaryLine({
        tileBenchRun: run!.tileBenchRun ?? tileBenchRun, tileSize: run!.tileSize ?? tileSize, observedFps: run!.observedFps,
        intervalsMs: run!.intervalsMs, streamingMeanMs: run!.cpuSystemsMs.streaming?.mean ?? null,
        tileLoads: run!.tileLoads, residentTilesMax: run!.residentTilesMax,
      })).join(' | ');
      return;
    }
    result.textContent = `${report.backend} · ${report.observedFps ?? 'n/a'} FPS · p95 ${report.intervalsMs?.p95.toFixed(2) ?? 'n/a'} ms · ${rendering}`;
  };
  button.addEventListener('click', () => {
    if (page.hidden) return;
    if (mode !== '1') profiler.cancel('Benchmark cancelled.');
    else if (profiler.phase() === 'recording') profiler.stop();
    else profiler.start();
    render();
  });
  const serialize = () => {
    if (mode === 'tilebench') {
      const runs = finishTileBenchRun();
      if (!runs.length) return null;
      return { format: 'openvice-tile-size-benchmark-v1', runs };
    }
    return serializeRun();
  };
  download.addEventListener('click', () => {
    const report = serialize();
    if (!report) return;
    const href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const anchor = page.createElement('a');
    anchor.href = href;
    anchor.download = `openvice-${mode === 'tilebench' ? 'tilebench' : mode === 'benchmark' ? 'benchmark' : 'profile'}-${requestedBackend}.json`;
    anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
  const blur = (): void => {
    profiler.cancel('The window lost focus. Run again with the game in the foreground.');
    render();
  };
  const visibility = (): void => { if (page.hidden) blur(); };
  win.addEventListener('blur', blur);
  page.addEventListener('visibilitychange', visibility);
  visibility();
  render();
  return {
    startFrame: profiler.startFrame,
    isRecording: profiler.isRecording,
    measure: profiler.measure,
    getMovement: profiler.getMovement,
    cancelBenchmark(reason: string) {
      if (mode !== '1') { profiler.cancel(reason); render(); }
    },
    endFrame() {
      if (profiler.isRecording()) {
        const measurements = getMeasurements();
        profiler.endFrame(canvas
          ? { ...measurements, drawingBuffer: { width: canvas.width, height: canvas.height } } : measurements);
      }
      render();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      profiler.cancel('Scene stopped.');
      win.removeEventListener('blur', blur);
      page.removeEventListener('visibilitychange', visibility);
      panel.remove();
    },
  };
}
