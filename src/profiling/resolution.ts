import { summarizeMilliseconds } from './index.ts';
import type { PerformanceTrace } from './trace.ts';

export const RESOLUTION_MODE = 'resolution';
const order = [1, .75, .75, 1] as const;
type Scale = typeof order[number];
const warmupMs = 2500, sampleMs = 6000, drainMs = 500;
type Sample = Pick<ReturnType<PerformanceTrace['report']>, 'backend' | 'frames' | 'gpuTiming' | 'elapsedMs' | 'shadowRefreshes'>;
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
  setScale: (scale: Scale) => void, readView: () => View, canvas: HTMLCanvasElement) {
  const page = host.ownerDocument, win = page.defaultView!;
  const panel = page.createElement('section');
  panel.id = 'scene-profiling';
  panel.setAttribute('aria-label', 'Render resolution benchmark');
  const heading = page.createElement('h2');
  heading.textContent = 'Render resolution benchmark';
  const instructions = page.createElement('p');
  instructions.textContent = 'Downtown, fixed camera, High and shadows on. Four short runs. Keep this tab focused and its size fixed.';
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
  let phase: 'warmup' | 'recording' | 'settling' | 'complete' | 'cancelled' = 'warmup';
  const runs: Array<{
    scale: Scale; drawingBuffer: { width: number; height: number }; backend: Sample['backend'];
    elapsedMs: number; timing: Sample['gpuTiming']; shadows: Sample['shadowRefreshes']; frames: Sample['frames'];
  }> = [];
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
    anchor.href = url; anchor.download = 'openvice-resolution-benchmark.json'; anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const complete = () => {
    phase = 'complete';
    resizeObserver.disconnect();
    const scales = ([1, .75] as const).map(scale => {
      const selected = runs.filter(r => r.scale === scale);
      return { scale, drawingBuffer: selected[0]!.drawingBuffer, ...resolutionMetrics(selected.flatMap(r => r.frames)) };
    });
    report = { format: 'openvice-resolution-benchmark-v1', scene: 'downtown-crossing', quality: 'high',
      shadowsEnabled: true, viewport: initial, backend: runs[0]!.backend, userAgent: win.navigator.userAgent,
      scales, runs: runs.map(({ frames, ...run }) => ({ ...run, ...resolutionMetrics(frames) })),
      notes: ['Same stationary view, with live traffic and residents disabled. The order is 100%, 75%, 75%, 100%.',
        'GPU timestamps are sparse. Missing measurements are unavailable, not zero. CPU submission is not GPU time.',
        'Intervals of at least 25 ms are reported without assuming the display refresh rate.'] };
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
    tick(time: number) {
      if (phase === 'complete' || phase === 'cancelled') return;
      if (page.hidden) { blur(); return; }
      if ((win.devicePixelRatio || 1) !== initial.dpr) {
        cancel('Pixel ratio changed. Reload at a fixed size.'); return;
      }
      since ??= time;
      if (phase === 'warmup' && time - since >= warmupMs) {
        buffer = { width: canvas.width, height: canvas.height };
        trace.start(); phase = 'recording'; since = time;
        show(`Measuring ${label()}…`);
      } else if (phase === 'recording' && time - since >= sampleMs) {
        trace.stop(); phase = 'settling'; since = time;
      } else if (phase === 'settling' && time - since >= drainMs) {
        const sample = trace.report();
        if (!sample.frames.some(frame => frame.nextFrameMs !== null)) {
          cancel('Too few frames were captured. Reload to try again.'); return;
        }
        runs.push({ scale: order[index]!, drawingBuffer: buffer, backend: sample.backend, elapsedMs: sample.elapsedMs,
          timing: sample.gpuTiming, shadows: sample.shadowRefreshes, frames: sample.frames });
        if (++index === order.length) { complete(); return; }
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
