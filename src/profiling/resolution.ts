import { summarizeMilliseconds } from './index.ts';
import { buildDriveDetail } from './drive-detail.ts';
import type { PerformanceTrace } from './trace.ts';
import { DRIVE_STEPS, DRIVE_TARGET_MPS, driveLaneError } from './resolution-route.ts';

export const RESOLUTION_MODE = 'resolution';
const order = [1, .75, .75, 1] as const;
type Scale = typeof order[number];
const warmupMs = 2500, sampleMs = 6000, drainMs = 500, driveLimitMs = 45_000;
type Sample = Pick<ReturnType<PerformanceTrace['report']>, 'backend' | 'frames' | 'events' | 'gpuTiming' | 'elapsedMs' | 'shadowRefreshes'>;
type RoutePoint = { x: number; z: number; speed: number };
type Route = { steps: number; maxLaneError: number; tiles: Set<string>; checkpoints: RoutePoint[] };
type View = { width: number; height: number; dpr: number };
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const present = (values: (number | null | undefined)[]) => values.filter((x): x is number => x != null);

export function resolutionMetrics(frames: Sample['frames']) {
  const intervals = present(frames.map(f => f.nextFrameMs));
  const elapsed = sum(intervals);
  return {
    frames: frames.length,
    fps: elapsed > 0 ? Math.round(intervals.length * 100_000 / elapsed) / 100 : null,
    intervalsMs: summarizeMilliseconds(intervals),
    intervalsAtLeast25MsPct: intervals.length
      ? Math.round(1000 * intervals.filter(ms => ms >= 25).length / intervals.length) / 10 : null,
    gpuMainMs: summarizeMilliseconds(present(frames.map(f => f.gpuMs?.mainMs))),
    gpuShadowMs: summarizeMilliseconds(present(frames.map(f => f.gpuMs?.shadowPassMs))),
    gpuWholeRenderMs: summarizeMilliseconds(present(frames.map(f => f.gpuMs?.renderMs))),
    cpuSubmissionMs: summarizeMilliseconds(present(frames.map(f => f.cpuMs['render-submission']))),
  };
}

export function createResolutionBenchmark(host: HTMLElement, trace: PerformanceTrace,
  setScale: (scale: Scale) => void, readView: () => View, canvas: HTMLCanvasElement,
  restartDrive?: () => void) {
  const page = host.ownerDocument, win = page.defaultView!;
  const panel = page.createElement('section');
  panel.id = 'scene-profiling';
  panel.setAttribute('aria-label', restartDrive ? 'Driving resolution benchmark' : 'Render resolution benchmark');
  const heading = page.createElement('h2');
  heading.textContent = restartDrive ? 'Driving resolution benchmark' : 'Render resolution benchmark';
  const instructions = page.createElement('p');
  instructions.textContent = restartDrive
    ? 'Automatic Downtown drive, High and shadows on. Four fresh runs. Keep this tab focused and its size fixed.'
    : 'Downtown, fixed camera, High and shadows on. Four short runs. Keep this tab focused and its size fixed.';
  const status = page.createElement('p');
  status.id = 'profiling-status';
  status.role = 'status';
  const results = page.createElement('output');
  results.id = 'profiling-result';
  results.style.whiteSpace = 'pre-line';
  const cancelButton = page.createElement('button');
  cancelButton.textContent = 'Cancel benchmark';
  const download = page.createElement('button');
  download.textContent = 'Download benchmark JSON';
  download.hidden = true;
  panel.append(heading, instructions, status, results, cancelButton, ' ', download);
  host.after(panel);

  const initial = readView();
  let index = 0, since: number | undefined;
  let phase: 'loading' | 'warmup' | 'recording' | 'settling' | 'complete' | 'cancelled' = 'warmup';
  const runs: Array<{
    scale: Scale; drawingBuffer: { width: number; height: number }; backend: Sample['backend'];
    elapsedMs: number; timing: Sample['gpuTiming']; shadows: Sample['shadowRefreshes']; frames: Sample['frames']; events: Sample['events'];
    route?: { steps: number; maxLaneError: number; tiles: string[]; checkpoints: RoutePoint[]; chunkActivations: number; collisionWaitFrames: number };
  }> = [];
  let route: Route | undefined;
  let buffer: { width: number; height: number };
  let report: object | undefined;
  const show = (text: string) => { status.dataset.phase = phase; status.textContent = text; };
  const label = () => `${order[index]! * 100}% · run ${index + 1} of ${order.length}`;
  show(`Warming up ${label()}…`);
  const cancel = (reason: string) => {
    if (phase === 'complete' || phase === 'cancelled') return;
    trace.stop();
    phase = 'cancelled';
    resizeObserver.disconnect();
    setScale(1);
    cancelButton.hidden = true;
    show(reason);
  };
  const blur = () => cancel('Window lost focus. Reload with the game in the foreground.');
  const visibility = () => { if (page.hidden) blur(); };
  const resizeObserver = new ResizeObserver(() => {
    const view = readView();
    if (view.width !== initial.width || view.height !== initial.height)
      cancel('Viewport size changed. Reload at a fixed size.');
  });
  resizeObserver.observe(host);
  win.addEventListener('blur', blur);
  page.addEventListener('visibilitychange', visibility);
  cancelButton.addEventListener('click', () => cancel('Benchmark cancelled. Reload to try again.'));
  download.addEventListener('click', () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const anchor = page.createElement('a');
    anchor.href = url; anchor.download = restartDrive ? 'openvice-resolution-drive.json' : 'openvice-resolution-benchmark.json'; anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const complete = () => {
    phase = 'complete';
    resizeObserver.disconnect();
    const scales = ([1, .75] as const).map(scale => {
      const selected = runs.filter(r => r.scale === scale);
      return { scale, drawingBuffer: selected[0]!.drawingBuffer, ...resolutionMetrics(selected.flatMap(r => r.frames)) };
    });
    report = { format: restartDrive ? 'openvice-resolution-drive-v1' : 'openvice-resolution-benchmark-v1',
      scene: restartDrive ? 'downtown-eastbound-boulevard' : 'downtown-crossing',
      ...(restartDrive ? { routeFixedSteps: DRIVE_STEPS, targetMps: DRIVE_TARGET_MPS, driveDetail: buildDriveDetail(runs) } : {}), quality: 'high',
      shadowsEnabled: true, viewport: initial, backend: runs[0]!.backend, userAgent: win.navigator.userAgent,
      scales, runs: runs.map(({ frames, events: _events, ...run }) => ({ ...run, ...resolutionMetrics(frames) })),
      notes: [restartDrive ? 'Same car and eastbound lane with live traffic and residents disabled; each run starts a fresh scene. Tile streaming stays active.'
        : 'Same stationary view, with live traffic and residents disabled.', 'The order is 100%, 75%, 75%, 100%.',
        'GPU timestamps are sparse. Missing measurements are unavailable, not zero. CPU submission is not GPU time.',
        'Intervals of at least 25 ms are reported without assuming the display refresh rate.',
        ...(restartDrive ? ['Drive sections use simulation steps, not elapsed wall time. Submitted groups are counts, not GPU durations. Events in selected frames show overlap, not causation.'] : [])] };
    const mode = runs[0]!.backend === 'webgpu' ? 'GPU main' : 'GPU whole render';
    results.textContent = scales.map(s => {
      const gpu = s.gpuMainMs ?? s.gpuWholeRenderMs;
      return `${s.scale * 100}% · ${s.drawingBuffer.width}×${s.drawingBuffer.height} · ${s.fps ?? 'n/a'} FPS · p95 ${s.intervalsMs?.p95 ?? 'n/a'} ms · ≥25 ms: ${s.intervalsAtLeast25MsPct ?? 'n/a'}% · ${mode}: ${gpu ? `${gpu.median} ms median / ${gpu.p95} ms p95 (n=${gpu.samples})` : 'unavailable'}`;
    }).join('\n');
    show(`Comparison complete · ${runs[0]!.backend}`);
    download.hidden = false;
    cancelButton.hidden = true;
  };
  visibility();
  return {
    cancelled: () => phase === 'cancelled',
    attach(nextTrace: PerformanceTrace, nextScale: typeof setScale, nextCanvas: HTMLCanvasElement) {
      if (phase !== 'loading') return;
      trace = nextTrace;
      setScale = nextScale;
      canvas = nextCanvas;
      setScale(order[index]!);
      since = undefined;
      phase = 'warmup';
      show(`Warming up ${label()}…`);
    },
    traceDriveStep: () => route?.steps,
    driving: () => phase === 'recording' && trace.active() && route !== undefined && route.steps < DRIVE_STEPS,
    routeStep(point: RoutePoint, tile: string, entry: RoutePoint) {
      if (phase !== 'recording' || !route || route.steps >= DRIVE_STEPS) return;
      if (route.steps === 0) route.checkpoints.push(entry);
      route.steps++;
      route.tiles.add(tile);
      route.maxLaneError = Math.max(route.maxLaneError, driveLaneError(point.x, point.z));
      if (route.steps % 60 === 0) route.checkpoints.push(point);
    },
    tick(time: number) {
      if (phase === 'loading' || phase === 'complete' || phase === 'cancelled') return;
      if (page.hidden) { blur(); return; }
      if ((win.devicePixelRatio || 1) !== initial.dpr) {
        cancel('Pixel ratio changed. Reload at a fixed size.'); return;
      }
      since ??= time;
      if (phase === 'warmup' && time - since >= warmupMs) {
        buffer = { width: canvas.width, height: canvas.height };
        if (restartDrive) route = { steps: 0, maxLaneError: 0, tiles: new Set(), checkpoints: [] };
        trace.start(restartDrive ? driveLimitMs : undefined); phase = 'recording'; since = time;
        show(`Measuring ${label()}…`);
      } else if (phase === 'recording' && route && !trace.active()) {
        cancel(`Run ${index + 1} stopped at ${route.steps} of ${DRIVE_STEPS} steps (${driveLimitMs / 1000}-second sampling limit).`); return;
      } else if (phase === 'recording' && (route ? route.steps >= DRIVE_STEPS : time - since >= sampleMs)) {
        trace.stop(); phase = 'settling'; since = time;
      } else if (phase === 'settling' && time - since >= drainMs) {
        const sample = trace.report();
        if (!sample.frames.some(frame => frame.nextFrameMs !== null)) {
          cancel('Too few frames were captured. Reload to try again.'); return;
        }
        const previousScale = runs.find(r => r.scale === order[index]);
        if ((runs[0] && runs[0].backend !== sample.backend)
          || (previousScale && (buffer.width !== previousScale.drawingBuffer.width || buffer.height !== previousScale.drawingBuffer.height))) {
          cancel('Backend or drawing buffer changed. Reload at a fixed size.'); return;
        }
        const checkpointDelta = (a: RoutePoint, b: RoutePoint) => Math.hypot(a.x - b.x, a.z - b.z);
        const firstRoute = runs[0]?.route;
        const routeReport = route ? {
          ...route, tiles: [...route.tiles], chunkActivations: sample.events.filter(e => e.kind === 'chunk-activate').length,
          collisionWaitFrames: sample.frames.filter(f => f.collisionWait).length,
        } : undefined;
        if (route && (route.tiles.size < 3 || route.maxLaneError > 2.5
          || route.checkpoints.at(-1)!.x - route.checkpoints[0]!.x < 80
          || (firstRoute && route.checkpoints.some((p, i) => checkpointDelta(p, firstRoute.checkpoints[i]!) > .75
            || Math.abs(p.speed - firstRoute.checkpoints[i]!.speed) > .75)))) {
          cancel('The car did not match the fixed route. Reload to try again.'); return;
        }
        runs.push({ scale: order[index]!, drawingBuffer: buffer, backend: sample.backend, elapsedMs: sample.elapsedMs,
          timing: sample.gpuTiming, shadows: sample.shadowRefreshes, frames: sample.frames, events: sample.events, ...(routeReport ? {route: routeReport} : {}) });
        if (++index === order.length) { complete(); return; }
        if (restartDrive) {
          phase = 'loading';
          show(`Resetting the scene for ${label()}…`);
          queueMicrotask(() => { if (phase === 'loading') restartDrive(); });
          return;
        }
        setScale(order[index]!);
        since = time; phase = 'warmup';
        show(`Warming up ${label()}…`);
      }
    },
    cancel,
    dispose() {
      trace.stop(); resizeObserver.disconnect(); win.removeEventListener('blur', blur);
      page.removeEventListener('visibilitychange', visibility); panel.remove();
    },
  };
}
