import { routeMovement, summarizeMilliseconds } from './index.ts';
import type { PerformanceTrace } from './trace.ts';

/**
 * Real-load route benchmark (profiler P2): unlike the isolated diagnostics,
 * this runs the live world — traffic, residents, police, weather and the
 * weekly market stay enabled. Four segments (Downtown, market, Portside,
 * Downtown control repeat), each with its own warm-up and F3 trace, so
 * teleports between places never pollute a sample. Reporting leads with the
 * frame tail (p95/p99/max, over-budget counts), not the mean.
 */
export type RealLoadSegment = { id: string; label: string; start: { x: number; z: number } };
type View = { width: number; height: number; dpr: number };

const warmupMs = 2500, sampleMs = 6000, drainMs = 500;
const cpuKinds = ['simulation', 'traffic', 'residents-police', 'streaming',
  'render-sync', 'render-submission', 'hud-minimap'] as const;

const present = (values: (number | null | undefined)[]) => values.filter((x): x is number => x != null);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

type TraceReport = ReturnType<PerformanceTrace['report']>;

/** Frame-tail-first metrics for one segment trace. Exported for tests. */
export function realLoadMetrics(report: TraceReport) {
  const frames = report.frames;
  const intervals = present(frames.map(f => f.nextFrameMs));
  const elapsed = sum(intervals);
  return {
    frames: frames.length,
    fps: elapsed > 0 ? Math.round(intervals.length * 100_000 / elapsed) / 100 : null,
    intervalsMs: summarizeMilliseconds(intervals),
    over16_7ms: intervals.filter(ms => ms > 1000 / 60).length,
    over33_3ms: intervals.filter(ms => ms > 1000 / 30).length,
    gpuMainMs: summarizeMilliseconds(present(frames.map(f => f.gpuMs?.mainMs))),
    gpuShadowMs: summarizeMilliseconds(present(frames.map(f => f.gpuMs?.shadowPassMs))),
    cpuMs: Object.fromEntries(cpuKinds.map(kind =>
      [kind, summarizeMilliseconds(present(frames.map(f => f.cpuMs[kind])))])),
    drawCalls: summarizeMilliseconds(present(frames.map(f => f.drawCalls))),
    triangles: summarizeMilliseconds(present(frames.map(f => f.triangles))),
    materialBuilds: sum(frames.map(f => f.materialBuilds)),
    collisionWaitFrames: frames.filter(f => f.collisionWait).length,
    chunkActivations: report.events.filter(e => e.kind === 'chunk-activate').length,
    droppedEvents: report.droppedEvents,
  };
}

export function createRealLoadBenchmark(host: HTMLElement, trace: PerformanceTrace,
  segments: readonly RealLoadSegment[], teleport: (segment: RealLoadSegment) => void,
  readView: () => View, terrainReady: () => boolean) {
  const page = host.ownerDocument, win = page.defaultView!;
  const panel = page.createElement('section');
  panel.id = 'scene-profiling';
  panel.setAttribute('aria-label', 'Real-load route benchmark');
  const heading = page.createElement('h2');
  heading.textContent = 'Real-load route benchmark';
  const instructions = page.createElement('p');
  instructions.textContent = 'Live world with traffic, residents, weather and market. '
    + 'Downtown, market, Portside, then Downtown again as control. Keep this tab focused and its size fixed.';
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
  let index = 0, since: number | undefined, steps = 0;
  let phase: 'warmup' | 'recording' | 'settling' | 'complete' | 'cancelled' = 'warmup';
  const runs: Array<{ segment: string; label: string; start: { x: number; z: number };
    backend: TraceReport['backend']; elapsedMs: number; metrics: ReturnType<typeof realLoadMetrics>;
    trace: TraceReport }> = [];
  let report: object | undefined;
  const show = (text: string) => { status.dataset.phase = phase; status.textContent = text; };
  const label = () => `${segments[index]!.label} · segment ${index + 1} of ${segments.length}`;
  const cancel = (reason: string) => {
    if (phase === 'complete' || phase === 'cancelled') return;
    trace.stop();
    phase = 'cancelled';
    resizeObserver.disconnect();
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
    anchor.href = url; anchor.download = 'openvice-real-load-benchmark.json'; anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const beginSegment = () => {
    steps = 0;
    since = undefined;
    phase = 'warmup';
    teleport(segments[index]!);
    trace.gap();
    show(`Warming up ${label()}…`);
  };
  const complete = () => {
    phase = 'complete';
    resizeObserver.disconnect();
    cancelButton.hidden = true;
    const first = runs[0]!, control = runs.at(-1)!;
    report = { format: 'openvice-real-load-benchmark-v1',
      scene: 'downtown-market-portside-control',
      liveSystems: ['traffic', 'residents', 'police', 'weather-rain', 'weekly-market'],
      warmupMs, sampleMs, viewport: initial, backend: first.backend,
      userAgent: win.navigator.userAgent,
      controlDeltaP95Ms: first.metrics.intervalsMs && control.metrics.intervalsMs
        ? Math.round((control.metrics.intervalsMs.p95 - first.metrics.intervalsMs.p95) * 1000) / 1000 : null,
      segments: runs,
      notes: ['Each segment teleports, warms up, then records its own F3 trace (schema 2) while walking a small square.',
        'The last segment repeats Downtown as a warm-cache control; compare its frame tail with the first segment before trusting drift.',
        'Traffic, residents, police, rain and the forced-open weekly market stay live; this is gameplay load, not an isolated scene.',
        'GPU timestamps are sparse. Missing measurements are unavailable, not zero. CPU submission is not GPU time.'] };
    results.textContent = runs.map(run => {
      const m = run.metrics;
      return `${run.label} · ${m.fps ?? 'n/a'} FPS · p95 ${m.intervalsMs?.p95 ?? 'n/a'} ms · p99 ${m.intervalsMs?.p99 ?? 'n/a'} ms`
        + ` · max ${m.intervalsMs?.max ?? 'n/a'} ms · over 33.3 ms: ${m.over33_3ms}`
        + ` · GPU main ${m.gpuMainMs ? `${m.gpuMainMs.median} ms median / ${m.gpuMainMs.p95} ms p95 (n=${m.gpuMainMs.samples})` : 'unavailable'}`;
    }).join('\n');
    show(`Benchmark complete · ${first.backend}`);
    download.hidden = false;
  };
  beginSegment();
  visibility();
  return {
    cancelled: () => phase === 'cancelled',
    /** Scripted walking input for the fixed-step clock; idle outside recording. */
    movement() {
      if (phase !== 'recording') return null;
      return routeMovement(steps++ % 300);
    },
    tick(time: number) {
      if (phase === 'complete' || phase === 'cancelled') return;
      if (page.hidden) { blur(); return; }
      if ((win.devicePixelRatio || 1) !== initial.dpr) {
        cancel('Pixel ratio changed. Reload at a fixed size.'); return;
      }
      since ??= time;
      if (phase === 'warmup' && time - since >= warmupMs) {
        if (!terrainReady()) { since = time - warmupMs + 250; return; }
        trace.start(sampleMs + drainMs + 2000);
        phase = 'recording'; since = time;
        show(`Measuring ${label()}…`);
      } else if (phase === 'recording' && time - since >= sampleMs) {
        trace.stop(); phase = 'settling'; since = time;
      } else if (phase === 'settling' && time - since >= drainMs) {
        const sample = trace.report();
        if (!sample.frames.some(frame => frame.nextFrameMs !== null)) {
          cancel('Too few frames were captured. Reload to try again.'); return;
        }
        if (runs[0] && runs[0].backend !== sample.backend) {
          cancel('Backend changed. Reload at a fixed size.'); return;
        }
        const segment = segments[index]!;
        runs.push({ segment: segment.id, label: segment.label, start: segment.start,
          backend: sample.backend, elapsedMs: sample.elapsedMs,
          metrics: realLoadMetrics(sample), trace: sample });
        if (++index === segments.length) { complete(); return; }
        beginSegment();
      }
    },
    cancel,
    dispose() {
      trace.stop(); resizeObserver.disconnect(); win.removeEventListener('blur', blur);
      page.removeEventListener('visibilitychange', visibility); panel.remove();
    },
  };
}
