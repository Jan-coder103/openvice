import { summarizeMilliseconds } from './index.ts';
import { buildDriveDetail } from './drive-detail.ts';
import type { PerformanceTrace } from './trace.ts';
import { DRIVE_STEPS, DRIVE_TARGET_MPS, driveLaneError } from './resolution-route.ts';

export const RESOLUTION_MODE = 'resolution';
export const UPSCALING_DRIVE_MODE = 'upscaling-drive';
export type BenchmarkRenderScale = 1 | .75 | .5;
const native = { scale: 1, fsr: false, label: '100% native' } as const;
const normal = { scale: .75, fsr: false, label: '75% normal' } as const;
const fsr = { scale: .75, fsr: true, label: '75% FSR 1' } as const;
const half = { scale: .5, fsr: false, label: '50% normal' } as const;
const halfFsr = { scale: .5, fsr: true, label: '50% FSR 1' } as const;
const variants = [native, normal, fsr, half, halfFsr] as const;
const baseOrder = [native, normal, normal, native] as const;
export const upscalingDriveOrder = [...variants, ...[...variants].reverse()];
type Size = { width: number; height: number };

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
  setScale: (scale: BenchmarkRenderScale, upscaling?: boolean) => void, readView: () => View, canvas: HTMLCanvasElement,
  restartDrive?: () => void, upscaling?: { supported: boolean; sourceSize: () => Size }) {
  const compareUpscaling = upscaling !== undefined;
  const order = compareUpscaling ? upscalingDriveOrder : baseOrder;
  let sourceSize = upscaling?.sourceSize;
  const title = compareUpscaling ? 'Driving upscaling benchmark' : restartDrive ? 'Driving resolution benchmark' : 'Render resolution benchmark';
  const page = host.ownerDocument, win = page.defaultView!;
  const panel = page.createElement('section');
  panel.id = 'scene-profiling';
  panel.setAttribute('aria-label', title);
  const heading = page.createElement('h2');
  heading.textContent = title;
  const instructions = page.createElement('p');
  instructions.textContent = compareUpscaling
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
    scale: BenchmarkRenderScale; fsr?: boolean; sceneBuffer?: Size; drawingBuffer: { width: number; height: number }; backend: Sample['backend'];
    elapsedMs: number; timing: Sample['gpuTiming']; shadows: Sample['shadowRefreshes']; frames: Sample['frames']; events: Sample['events'];
    route?: { steps: number; maxLaneError: number; tiles: string[]; checkpoints: RoutePoint[]; chunkActivations: number; collisionWaitFrames: number };
  }> = [];
  let route: Route | undefined;
  let buffer: Size, sceneBuffer: Size;
  let report: object | undefined;
  const show = (text: string) => { status.dataset.phase = phase; status.textContent = text; };
  const label = () => `${compareUpscaling ? order[index]!.label : order[index]!.scale * 100 + '%'} · run ${index + 1} of ${order.length}`;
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
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const anchor = page.createElement('a');
    anchor.href = url; anchor.download = compareUpscaling ? 'openvice-upscaling-drive.json' : restartDrive ? 'openvice-resolution-drive.json' : 'openvice-resolution-benchmark.json'; anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const complete = () => {
    phase = 'complete';
    resizeObserver.disconnect();
    const scales = (compareUpscaling ? variants : [native, normal]).map(variant => {
      const selected = runs.filter(r => r.scale === variant.scale && !!r.fsr === variant.fsr);
      const first = selected[0]!;
      return { scale: variant.scale, drawingBuffer: first.drawingBuffer,
        ...(compareUpscaling ? { fsr: variant.fsr, label: variant.label, sceneBuffer: first.sceneBuffer } : {}),
        ...metrics(selected.flatMap(r => r.frames)) };
    });
    report = { format: compareUpscaling ? 'openvice-upscaling-drive-v1' : restartDrive ? 'openvice-resolution-drive-v1' : 'openvice-resolution-benchmark-v1',
      scene: restartDrive ? 'downtown-eastbound-boulevard' : 'downtown-crossing',
      ...(restartDrive ? { routeFixedSteps: DRIVE_STEPS, targetMps: DRIVE_TARGET_MPS, driveDetail: buildDriveDetail(runs) } : {}), quality: 'high',
      shadowsEnabled: true, viewport: initial, backend: runs[0]!.backend, userAgent: win.navigator.userAgent,
      scales, runs: runs.map(({ frames, events: _events, ...run }) => ({ ...run, ...metrics(frames) })),
      notes: [restartDrive ? 'Same car and eastbound lane with live traffic and residents disabled; each run starts a fresh scene. Tile streaming stays active.'
        : 'Same stationary view, with live traffic and residents disabled.', compareUpscaling ? 'Order: ' + upscalingDriveOrder.map(variant => variant.label).join(', ') + '.'
          : 'The order is 100%, 75%, 75%, 100%.',
        ...(compareUpscaling ? ['drawingBuffer is canvas size; sceneBuffer is the internal render size.',
          'GPU main plus post-processing sums the world and any reconstruction/output passes from the same sample; excludes shadows.'] : []),
        'GPU timestamps are sparse. Missing measurements are unavailable, not zero. CPU submission is not GPU time.',
        'Intervals of at least 25 ms are reported without assuming the display refresh rate.',
        ...(restartDrive ? ['Drive sections use simulation steps, not elapsed wall time. Submitted groups are counts, not GPU durations. Events in selected frames show overlap, not causation.'] : [])] };
    const mode = runs[0]!.backend === 'webgpu' ? 'GPU main' : 'GPU whole render';
    results.textContent = scales.map(s => {
      const gpu = compareUpscaling && 'gpuMainAndPostProcessMs' in s ? s.gpuMainAndPostProcessMs : s.gpuMainMs ?? s.gpuWholeRenderMs;
      const subtitle = s.sceneBuffer ? `${s.sceneBuffer.width}×${s.sceneBuffer.height} scene → ${s.drawingBuffer.width}×${s.drawingBuffer.height} canvas` : `${s.drawingBuffer.width}×${s.drawingBuffer.height}`;
      return `${s.label ?? (s.scale * 100 + '%')} · ${subtitle} · ${s.fps ?? 'n/a'} FPS · p95 ${s.intervalsMs?.p95 ?? 'n/a'} ms · ≥25 ms: ${s.intervalsAtLeast25MsPct ?? 'n/a'}% · ${compareUpscaling ? 'GPU main + post' : mode}: ${gpu ? `${gpu.median} ms median / ${gpu.p95} ms p95 (n=${gpu.samples})` : 'unavailable'}`;
    }).join('\n');
    show(`Comparison complete · ${runs[0]!.backend}`);
    download.hidden = false;
    cancelButton.hidden = true;
  };
  visibility();
  if (upscaling && !upscaling.supported) cancel('FSR 1 comparison needs WebGPU. Use Driving resolution comparison on WebGL 2.');
  return {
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
        sceneBuffer = sourceSize?.() ?? buffer;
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
        const variant = order[index]!;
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
          || (firstRoute && route.checkpoints.some((p, i) => checkpointDelta(p, firstRoute.checkpoints[i]!) > .75
            || Math.abs(p.speed - firstRoute.checkpoints[i]!.speed) > .75)))) {
          cancel('The car did not match the fixed route. Reload to try again.'); return;
        }
        runs.push({ scale: variant.scale, ...(compareUpscaling ? { fsr: variant.fsr, sceneBuffer } : {}), drawingBuffer: buffer, backend: sample.backend, elapsedMs: sample.elapsedMs,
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
