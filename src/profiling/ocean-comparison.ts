import { sampleIsland } from '../world/island.ts';
import { resolutionMetrics } from './resolution.ts';
import type { PerformanceTrace } from './trace.ts';

export const OCEAN_COMPARISON_MODE = 'ocean-comparison';
export const OCEAN_STYLES = ['original', 'revised'] as const;
const warmupMs = 5500, prerollMs = 1400, sampleMs = 10000, settleMs = 600;
type Style = typeof OCEAN_STYLES[number];

export function oceanCamera(progress: number) {
  const x = -148 + Math.min(1, Math.max(0, progress)) * 36;
  return { x, y: .45, z: sampleIsland(x).ocean - 3.4 };
}

export function createOceanComparison(host: HTMLElement, trace: PerformanceTrace, canvas: HTMLCanvasElement,
  ready: () => boolean, setStyle: (style: Style) => boolean, settings: () => object) {
  const page = host.ownerDocument, win = page.defaultView!;
  const panel = page.createElement('section'), heading = page.createElement('h2'), info = page.createElement('p');
  const status = page.createElement('p'), summary = page.createElement('output');
  const cancelButton = page.createElement('button'), download = page.createElement('button');
  panel.id = 'scene-profiling';
  heading.textContent = 'Ocean comparison';
  info.textContent = 'Same South Beach camera flight twice on High. Keep this tab focused and its size fixed.';
  status.id = 'profiling-status'; status.role = 'status';
  summary.style.whiteSpace = 'pre-line';
  cancelButton.textContent = 'Cancel benchmark';
  download.textContent = 'Download benchmark JSON'; download.hidden = true;
  panel.append(heading, info, status, summary, cancelButton, ' ', download); host.after(panel);

  const dimensions = () => [canvas.width, canvas.height, win.devicePixelRatio || 1];
  let initial: number[] | undefined;
  let index = 0, since: number | undefined, route = 0;
  let phase: 'preparing'|'warmup'|'preroll'|'recording'|'settling'|'complete'|'cancelled' = 'preparing';
  const runs: Array<{ style: Style; metrics: ReturnType<typeof resolutionMetrics>; scene: object;
    trace: ReturnType<PerformanceTrace['report']> }> = [];
  const show = (message: string) => { status.dataset.phase = phase; status.textContent = message; };
  const cancel = (reason: string) => {
    if (phase === 'complete' || phase === 'cancelled') return;
    if (phase === 'recording') trace.stop();
    phase = 'cancelled'; show(reason); cancelButton.hidden = true;
  };
  const blur = () => cancel('Window lost focus. Reload with the game in the foreground.');
  const visibility = () => { if (page.hidden) blur(); };
  win.addEventListener('blur', blur); page.addEventListener('visibilitychange', visibility);
  cancelButton.addEventListener('click', () => cancel('Benchmark cancelled.'));
  setStyle('original'); show('Waiting for beach tiles…');
  download.addEventListener('click', () => {
    if (phase !== 'complete') return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'openvice-ocean-comparison-v1',
      scene: 'south-beach', order: OCEAN_STYLES, warmupMs, prerollMs, sampleMs,
      route: [oceanCamera(0), oceanCamera(.5), oceanCamera(1)],
      backend: runs[0]?.trace.backend, quality: 'high', drawingBuffer: initial?.slice(0, 2),
      pixelRatio: initial?.[2], userAgent: win.navigator.userAgent, runs,
      notes: ['Same dry daylight, camera path and water clock. Sky and ocean finish change together.',
        'Both variants preflight the route before recording. They share the scene and tile cache; the first run can still warm the browser.',
        'Frames are animation callbacks. Missing GPU samples are not zero.'] })], { type: 'application/json' }));
    const anchor = page.createElement('a');
    anchor.href = url; anchor.download = 'openvice-ocean-comparison.json'; anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const switchTo = (next: typeof phase, now: number, message: string) => { phase = next; since = now; show(message); };
  return {
    camera: () => oceanCamera(route),
    seconds: () => route * sampleMs / 1000 + 1,
    cancel,
    tick(now: number) {
      if (phase === 'complete' || phase === 'cancelled') return;
      if (page.hidden) { blur(); return; }
      if (initial?.some((value, i) => value !== dimensions()[i])) { cancel('Drawing buffer or pixel ratio changed. Reload at a fixed size.'); return; }
      since ??= now;
      const elapsed = now - since, style = OCEAN_STYLES[index]!;
      if (phase === 'preparing') {
        if (!ready()) { if (elapsed > 30_000) cancel('Beach tiles were not ready in time.'); return; }
        initial = dimensions();
        switchTo('warmup', now, `Warming up ${style}…`);
      } else if (phase === 'warmup') {
        route = Math.min(1, elapsed / warmupMs);
        if (route === 1) { route = 0; switchTo('preroll', now, `Preparing ${style}…`); }
      } else if (phase === 'preroll' && elapsed >= prerollMs && ready()) {
        trace.start(); switchTo('recording', now, `Measuring ${style}…`);
      } else if (phase === 'preroll' && elapsed >= 30_000) {
        cancel('Beach tiles were not ready in time.');
      } else if (phase === 'recording') {
        route = Math.min(1, elapsed / sampleMs);
        if (route === 1) { trace.stop(); switchTo('settling', now, 'Collecting timings…'); }
      } else if (phase === 'settling' && elapsed >= settleMs) {
        const sample = trace.report();
        if (!sample.frames.some(frame => frame.nextFrameMs !== null)) { cancel('Not enough frames.'); return; }
        runs.push({ style, metrics: resolutionMetrics(sample.frames), scene: settings(), trace: sample });
        if (++index === OCEAN_STYLES.length) {
          phase = 'complete'; cancelButton.hidden = true; download.hidden = false;
          summary.textContent = runs.map(run => `${run.style}: ${run.metrics.fps} FPS · p95 ${run.metrics.intervalsMs?.p95} ms`).join('\n');
          show('Comparison complete'); return;
        }
        if (!setStyle('revised')) { cancel('The ocean sky texture could not be loaded.'); return; }
        route = 0; switchTo('warmup', now, 'Warming up revised…');
      }
    },
    dispose() {
      cancel('Benchmark stopped.');
      win.removeEventListener('blur', blur); page.removeEventListener('visibilitychange', visibility); panel.remove();
    },
  };
}
