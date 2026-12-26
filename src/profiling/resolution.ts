import { summarizeMilliseconds } from './index.ts';
import { buildDriveDetail } from './drive-detail.ts';
import type { PerformanceTrace } from './trace.ts';
import { DRIVE_STEPS, DRIVE_TARGET_MPS, GROUND_DRIVE_STEPS, GROUND_DRIVE_TARGET_MPS, driveLaneError } from './resolution-route.ts';
import type { GroundVariant } from '../rendering/ground-maps.ts';

export const RESOLUTION_MODE = 'resolution';
export const UPSCALING_DRIVE_MODE = 'upscaling-drive';
export const GROUND_COMPARISON_MODE = 'ground-comparison';
export type BenchmarkRenderScale = 1 | .75 | .5;
const native = { scale: 1, fsr: false, label: '100% native' } as const;
const normal = { scale: .75, fsr: false, label: '75% normal' } as const;
const fsr = { scale: .75, fsr: true, label: '75% FSR 1' } as const;
const half = { scale: .5, fsr: false, label: '50% normal' } as const;
const halfFsr = { scale: .5, fsr: true, label: '50% FSR 1' } as const;
const variants = [native, normal, fsr, half, halfFsr] as const;
const baseOrder = [native, normal, normal, native] as const;
export const upscalingDriveOrder = [...variants, ...[...variants].reverse()];
const groundVariants = [
  { scale: 1, fsr: false, label: 'A · Original procedural', ground: 'original' },
  { scale: 1, fsr: false, label: 'B · Packed maps', ground: 'maps' },
  { scale: 1, fsr: false, label: 'C · Packed maps + material paths', ground: 'optimized' },
] as const;
export const groundDriveOrder = [...groundVariants, ...[...groundVariants].reverse()];
type Variant = { scale: BenchmarkRenderScale; fsr: boolean; label: string; ground?: GroundVariant };
type Size = { width: number; height: number };

const warmupMs = 2500, sampleMs = 6000, drainMs = 500, driveLimitMs = 45_000;
type Sample = Pick<ReturnType<PerformanceTrace['report']>, 'backend' | 'frames' | 'events' | 'gpuTiming' | 'elapsedMs' | 'shadowRefreshes' | 'context' | 'initialRenderSettings'>;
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

/** Per-frame timing evidence without the large live-render counters; mobile-friendly JSON. */
export function groundFrameSamples(frames: Sample['frames']) {
  return frames.map(f => ({ index: f.index, startMs: f.startMs, nextFrameMs: f.nextFrameMs,
    gpuMs: f.gpuMs, cpuSubmissionMs: f.cpuMs['render-submission'] ?? null,
    fixedSteps: f.fixedSteps, collisionWait: f.collisionWait }));
}

export function createResolutionBenchmark(host: HTMLElement, trace: PerformanceTrace,
  setScale: (scale: BenchmarkRenderScale, upscaling?: boolean) => void, readView: () => View, canvas: HTMLCanvasElement,
  restartDrive?: () => void, upscaling?: { supported: boolean; sourceSize: () => Size }, compareGround = false) {
  const compareUpscaling = upscaling !== undefined;
  const order: readonly Variant[] = compareGround ? groundDriveOrder : compareUpscaling ? upscalingDriveOrder : baseOrder;
  const driveSteps = compareGround ? GROUND_DRIVE_STEPS : DRIVE_STEPS;
  const driveMps = compareGround ? GROUND_DRIVE_TARGET_MPS : DRIVE_TARGET_MPS;
  const warmup = compareGround ? 3000 : warmupMs;
  const driveLimit = compareGround ? 180_000 : driveLimitMs;
  let sourceSize = upscaling?.sourceSize;
  const title = compareGround ? 'Ground shader comparison' : compareUpscaling ? 'Driving upscaling benchmark' : restartDrive ? 'Driving resolution benchmark' : 'Render resolution benchmark';
  const page = host.ownerDocument, win = page.defaultView!;
  const panel = page.createElement('section');
  panel.id = 'scene-profiling';
  panel.setAttribute('aria-label', title);
  const heading = page.createElement('h2');
  heading.textContent = title;
  const instructions = page.createElement('p');
  instructions.textContent = compareGround
    ? 'Six full-resolution dry High Downtown drives (A/B/C/C/B/A), 3 s warm-up, 20 s fixed-step route. Keep the tab focused and its size fixed.'
    : compareUpscaling
    ? 'Automatic Downtown drive, High and shadows on. Ten fresh runs. Keep this tab focused and its size fixed.'
    : restartDrive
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
    scale: BenchmarkRenderScale; fsr?: boolean; ground?: GroundVariant; context?: Sample['context']; initialRenderSettings?: Sample['initialRenderSettings']; sceneBuffer?: Size; drawingBuffer: { width: number; height: number }; backend: Sample['backend'];
    elapsedMs: number; timing: Sample['gpuTiming']; shadows: Sample['shadowRefreshes']; frames: Sample['frames']; events: Sample['events'];
    route?: { steps: number; maxLaneError: number; tiles: string[]; checkpoints: RoutePoint[]; chunkActivations: number; collisionWaitFrames: number };
  }> = [];
  let route: Route | undefined;
  let buffer: Size, sceneBuffer: Size;
  let report: object | undefined;
  const show = (text: string) => { status.dataset.phase = phase; status.textContent = text; };
  const label = () => `${compareGround || compareUpscaling ? order[index]!.label : order[index]!.scale * 100 + '%'} · run ${index + 1} of ${order.length}`;
  const configure = () => setScale(order[index]!.scale, order[index]!.fsr);
  const metrics = (frames: Sample['frames']) => {
    const base = resolutionMetrics(frames);
    if (!compareUpscaling) return base;
    return { ...base,
      gpuPostProcessMs: summarizeMilliseconds(present(frames.map(f => f.gpuMs?.postProcessMs))),
      gpuMainAndPostProcessMs: summarizeMilliseconds(present(frames.map(f => {
        const sample = f.gpuMs;
        if (sample?.mainMs == null || sample.postProcessMs == null) return null;
        return sample.mainMs + sample.postProcessMs;
      }))),
    };
  };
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
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, compareGround ? undefined : 2)], { type: 'application/json' }));
    const anchor = page.createElement('a');
    anchor.href = url; anchor.download = compareGround ? 'openvice-ground-comparison.json' : compareUpscaling ? 'openvice-upscaling-drive.json' : restartDrive ? 'openvice-resolution-drive.json' : 'openvice-resolution-benchmark.json'; anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const complete = () => {
    phase = 'complete';
    resizeObserver.disconnect();
    const choices: readonly Variant[] = compareGround ? groundVariants : compareUpscaling ? variants : [native, normal];
    const scales = choices.map(variant => {
      const selected = runs.filter(r => r.scale === variant.scale && !!r.fsr === variant.fsr && r.ground === variant.ground);
      const first = selected[0]!;
      return { scale: variant.scale, drawingBuffer: first.drawingBuffer,
        ...(compareUpscaling ? { fsr: variant.fsr, label: variant.label, sceneBuffer: first.sceneBuffer } : {}),
        ...(compareGround ? { ground: variant.ground, label: variant.label } : {}),
        ...metrics(selected.flatMap(r => r.frames)) };
    });
    report = { format: compareGround ? 'openvice-ground-comparison-v1' : compareUpscaling ? 'openvice-upscaling-drive-v1' : restartDrive ? 'openvice-resolution-drive-v1' : 'openvice-resolution-benchmark-v1',
      scene: restartDrive ? 'downtown-eastbound-boulevard' : 'downtown-crossing',
      ...(restartDrive ? { routeFixedSteps: driveSteps, targetMps: driveMps, ...(!compareGround ? { driveDetail: buildDriveDetail(runs) } : {}) } : {}),
      ...(compareGround ? { warmupMs: warmup, sampleSimulationSeconds: driveSteps / 60, weather: 'dry', order: groundDriveOrder.map(v => v.ground), renderScale: 1 } : {}), quality: 'high',
      shadowsEnabled: true, viewport: initial, backend: runs[0]!.backend, userAgent: win.navigator.userAgent,
      scales, runs: runs.map(({ frames, events, ...run }) => ({ ...run, ...metrics(frames), ...(compareGround ? { frames: groundFrameSamples(frames),
        startState: frames[0]?.state ?? null, endState: frames.at(-1)?.state ?? null,
        materialBuilds: sum(frames.map(f => f.materialBuilds)),
        events: events.filter(e => ['chunk-activate', 'collision-wait'].includes(e.kind)) } : {}) })),
      notes: [restartDrive ? 'Same car and eastbound lane with live traffic and residents disabled; each run starts a fresh scene. Tile streaming stays active.'
        : 'Same stationary view, with live traffic and residents disabled.', compareGround ? 'Order: A/B/C/C/B/A; dry High, 100% render scale. The full fixed-step route is 20 simulation seconds; wall exposure is reported per run.' : compareUpscaling ? 'Order: ' + upscalingDriveOrder.map(variant => variant.label).join(', ') + '.'
          : 'The order is 100%, 75%, 75%, 100%.',
        ...(compareUpscaling ? ['drawingBuffer is canvas size; sceneBuffer is the internal render size.',
          'GPU main plus post-processing sums the world and any reconstruction/output passes from the same sample; excludes shadows.'] : []),
        'GPU timestamps are sparse. Missing measurements are unavailable, not zero. CPU submission is not GPU time.',
        'Intervals of at least 25 ms are reported without assuming the display refresh rate.',
        ...(compareGround ? ['GPU main is WebGPU main-pass time; WebGL 2 reports whole-render time instead. Compare only the same backend. The final pending WebGL 2 sample may be unavailable.', 'Compact frame timing and sparse GPU samples are retained; use an ordinary F3 trace for detailed per-system stall analysis.'] : []),
        ...(restartDrive && !compareGround ? ['Drive sections use simulation steps, not elapsed wall time. Submitted groups are counts, not GPU durations. Events in selected frames show overlap, not causation.'] : [])] };
    const mode = runs[0]!.backend === 'webgpu' ? 'GPU main' : 'GPU whole render';
    results.textContent = scales.map(s => {
      const gpu = compareUpscaling && 'gpuMainAndPostProcessMs' in s ? s.gpuMainAndPostProcessMs : s.gpuMainMs ?? s.gpuWholeRenderMs;
      const subtitle = s.sceneBuffer ? `${s.sceneBuffer.width}×${s.sceneBuffer.height} scene → ${s.drawingBuffer.width}×${s.drawingBuffer.height} canvas` : `${s.drawingBuffer.width}×${s.drawingBuffer.height}`;
      return `${s.label ?? (s.scale * 100 + '%')} · ${subtitle} · ${s.fps ?? 'n/a'} FPS · p95 ${s.intervalsMs?.p95 ?? 'n/a'} ms · p99 ${s.intervalsMs?.p99 ?? 'n/a'} ms · ≥25 ms: ${s.intervalsAtLeast25MsPct ?? 'n/a'}% · ${compareUpscaling ? 'GPU main + post' : mode}: ${gpu ? `${gpu.median} ms median / ${gpu.p95} ms p95 (n=${gpu.samples})` : 'unavailable'}`;
    }).join('\n');
    show(`Comparison complete · ${runs[0]!.backend}`);
    download.hidden = false;
    cancelButton.hidden = true;
  };
  visibility();
  if (upscaling && !upscaling.supported) cancel('FSR 1 comparison needs WebGPU. Use Driving resolution comparison on WebGL 2.');
  return {
    groundVariant: () => order[index]?.ground ?? 'original',
    cancelled: () => phase === 'cancelled',
    attach(nextTrace: PerformanceTrace, nextScale: typeof setScale, nextCanvas: HTMLCanvasElement, nextSource?: () => Size, supported = true) {
      if (phase !== 'loading') return;
      trace = nextTrace;
      setScale = nextScale;
      canvas = nextCanvas;
      sourceSize = nextSource;
      if (compareUpscaling && !supported) { cancel('WebGPU became unavailable. No FSR 1 result was recorded.'); return; }
      configure();
      since = undefined;
      phase = 'warmup';
      show(`Warming up ${label()}…`);
    },
    traceDriveStep: () => route?.steps,
    driving: () => phase === 'recording' && trace.active() && route !== undefined && route.steps < driveSteps,
    routeStep(point: RoutePoint, tile: string, entry: RoutePoint) {
      if (phase !== 'recording' || !route || route.steps >= driveSteps) return;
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
      if (phase === 'warmup' && time - since >= warmup) {
        buffer = { width: canvas.width, height: canvas.height };
        sceneBuffer = sourceSize?.() ?? buffer;
        if (restartDrive) route = { steps: 0, maxLaneError: 0, tiles: new Set(), checkpoints: [] };
        trace.start(restartDrive ? driveLimit : undefined); phase = 'recording'; since = time;
        show(`Measuring ${label()}…`);
      } else if (phase === 'recording' && route && !trace.active()) {
        cancel(`Run ${index + 1} stopped at ${route.steps} of ${driveSteps} steps (${driveLimit / 1000}-second sampling limit).`); return;
      } else if (phase === 'recording' && (route ? route.steps >= driveSteps : time - since >= sampleMs)) {
        if (compareGround) trace.stopAtCallback(time); else trace.stop();
        phase = 'settling'; since = time;
      } else if (phase === 'settling' && time - since >= drainMs) {
        const sample = trace.report();
        if (!sample.frames.some(frame => frame.nextFrameMs !== null)) {
          cancel('Too few frames were captured. Reload to try again.'); return;
        }
        const variant = order[index]!;
        if (compareGround && sample.context?.flags.groundVariant !== variant.ground) {
          cancel('Ground shader did not match the selected variant.'); return;
        }
        const previousScale = runs.find(r => r.scale === variant.scale && !!r.fsr === variant.fsr);
        if ((runs[0] && runs[0].backend !== sample.backend)
          || (previousScale && (buffer.width !== previousScale.drawingBuffer.width || buffer.height !== previousScale.drawingBuffer.height))
          || (previousScale?.sceneBuffer && (sceneBuffer.width !== previousScale.sceneBuffer.width || sceneBuffer.height !== previousScale.sceneBuffer.height))) {
          cancel('Backend or drawing buffer changed. Reload at a fixed size.'); return;
        }
        if (compareUpscaling) {
          const full = runs[0]?.drawingBuffer ?? buffer;
          const width = Math.floor(full.width * variant.scale);
          const height = Math.floor(full.height * variant.scale);
          if (Math.abs(sceneBuffer.width - width) > 1 || Math.abs(sceneBuffer.height - height) > 1
            || Math.abs(buffer.width - (variant.fsr ? full.width : width)) > 1
            || Math.abs(buffer.height - (variant.fsr ? full.height : height)) > 1) {
            cancel('The source or canvas size did not match the selected variant.'); return;
          }
        }
        const checkpointDelta = (a: RoutePoint, b: RoutePoint) => Math.hypot(a.x - b.x, a.z - b.z);
        const firstRoute = runs[0]?.route;
        const routeReport = route ? {
          ...route, tiles: [...route.tiles], chunkActivations: sample.events.filter(e => e.kind === 'chunk-activate').length,
          collisionWaitFrames: sample.frames.filter(f => f.collisionWait).length,
        } : undefined;
        if (route && (route.tiles.size < 3 || route.maxLaneError > 2.5
          || route.checkpoints.at(-1)!.x - route.checkpoints[0]!.x < 80
          || (firstRoute && route.checkpoints.length !== firstRoute.checkpoints.length)
          || (firstRoute && route.checkpoints.some((p, i) => checkpointDelta(p, firstRoute.checkpoints[i]!) > .75
            || Math.abs(p.speed - firstRoute.checkpoints[i]!.speed) > .75)))) {
          cancel('The car did not match the fixed route. Reload to try again.'); return;
        }
        runs.push({ scale: variant.scale, ...(compareGround ? { ground: variant.ground, context: sample.context, initialRenderSettings: sample.initialRenderSettings } : {}), ...(compareUpscaling ? { fsr: variant.fsr, sceneBuffer } : {}), drawingBuffer: buffer, backend: sample.backend, elapsedMs: sample.elapsedMs,
          timing: sample.gpuTiming, shadows: sample.shadowRefreshes, frames: sample.frames, events: sample.events, ...(routeReport ? {route: routeReport} : {}) });
        if (++index === order.length) { complete(); return; }
        if (restartDrive) {
          phase = 'loading';
          show(`Resetting the scene for ${label()}…`);
          queueMicrotask(() => { if (phase === 'loading') restartDrive(); });
          return;
        }
        configure();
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
