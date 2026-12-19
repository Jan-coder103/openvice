import type { ResidentPose, ResidentVisual } from '../pedestrians/index.ts';
import { summarizeMilliseconds } from './index.ts';
import { resolutionMetrics } from './resolution.ts';
import type { PerformanceTrace } from './trace.ts';

export const NPC_STRESS_MODE = 'npc-stress';
export const NPC_STRESS_ORDER = [10, 20, 50, 10] as const;
export const NPC_STRESS_CENTER = { x: 1184, z: -154 } as const;
const WARMUP_MS = 3000, SAMPLE_MS = 8000, DRAIN_MS = 500, READY_LIMIT_MS = 30_000;

export function npcStressPose(index: number, seconds: number): ResidentPose {
  // Coprime stride distributes the smaller crowds over the same plaza area.
  const slot = index * 17 % 50;
  const row = Math.floor(slot / 10), column = slot % 10;
  const phase = 2 * seconds + row * .72;
  return { x: NPC_STRESS_CENTER.x + (column - 4.5) * 1.34 + .65 * Math.sin(phase),
    z: NPC_STRESS_CENTER.z + (row - 2) * 1.7, yaw: Math.cos(phase) >= 0 ? Math.PI / 2 : -Math.PI / 2,
    motion: 'walk', seconds: seconds + index * .31 };
}

type ReadView = () => { width: number; height: number; dpr: number };
type Art = () => { state: string; rigs: number; fallbacks: number };
type Run = ReturnType<typeof summarizeRun>;

function summarizeRun(npcs: number, intervals: readonly number[], trace: ReturnType<PerformanceTrace['report']>) {
  const ms = summarizeMilliseconds(intervals);
  const metrics = resolutionMetrics(trace.frames);
  return { npcs, ...metrics,
    fps: ms && ms.mean > 0 ? Math.round(100_000 / ms.mean) / 100 : null,
    intervalsMs: ms,
    intervalsAtLeast25MsPct: intervals.length ? Math.round(1000 * intervals.filter(dt => dt >= 25).length / intervals.length) / 10 : null,
    cpuActorAnimationMs: summarizeMilliseconds(trace.frames.flatMap(frame => frame.cpuMs['actor-animation'] ?? [])),
    cpuSceneMatricesMs: summarizeMilliseconds(trace.frames.flatMap(frame => frame.cpuMs['scene-matrices'] ?? [])),
    submittedDrawCalls: summarizeMilliseconds(trace.frames.flatMap(frame => frame.drawCalls ?? [])),
    submittedTriangles: summarizeMilliseconds(trace.frames.flatMap(frame => frame.triangles ?? [])),
    gpuTiming: trace.gpuTiming, shadows: trace.shadowRefreshes,
  };
}

export function createNpcStressBenchmark(host: HTMLElement, trace: PerformanceTrace, canvas: HTMLCanvasElement,
  readView: ReadView, add: (id: string) => ResidentVisual, art: Art, worldReady: () => boolean, cameraDistance: number) {
  const page = host.ownerDocument, win = page.defaultView!;
  const panel = page.createElement('section');
  panel.id = 'scene-profiling';
  panel.setAttribute('aria-label', 'NPC stress test');
  const title = page.createElement('h2');
  title.textContent = 'NPC stress test';
  const instructions = page.createElement('p');
  instructions.textContent = 'Civic Square · 10 → 20 → 50 → 10 walking NPCs. Keep this tab focused and its size fixed.';
  const status = page.createElement('p');
  status.id = 'profiling-status';
  status.role = 'status';
  const result = page.createElement('output');
  result.id = 'profiling-result';
  result.style.whiteSpace = 'pre-line';
  const stop = page.createElement('button');
  stop.textContent = 'Cancel benchmark';
  const download = page.createElement('button');
  download.textContent = 'Download benchmark JSON';
  download.hidden = true;
  const exit = page.createElement('a');
  exit.textContent = 'Normal game';
  exit.href = win.location.pathname;
  panel.append(title, instructions, status, result, stop, download, ' ', exit);
  host.after(panel);

  const initial = readView(), actors: ResidentVisual[] = [], runs: Run[] = [];
  let phase: 'preparing' | 'warmup' | 'recording' | 'settling' | 'complete' | 'cancelled' = 'preparing';
  let index = 0, since: number | undefined, animationStart: number | undefined, previous: number | undefined;
  let intervals: number[] = [];
  let buffer: { width: number; height: number } | undefined;
  let report: object | undefined;
  const show = (message: string) => { status.dataset.phase = phase; status.textContent = message; };
  const count = () => NPC_STRESS_ORDER[index]!;
  const label = () => `${count()} NPCs · run ${index + 1} of ${NPC_STRESS_ORDER.length}`;
  function release() { for (const actor of actors.splice(0)) actor.dispose(); }
  function prepare() {
    release();
    for (let i = 0; i < count(); i++) {
      const actor = add(`npc-stress:${i}`);
      actors.push(actor);
      actor.move(npcStressPose(i, 0));
    }
    phase = 'preparing'; since = undefined; animationStart = undefined;
    show(`Preparing ${label()}…`);
  }
  function cancel(reason: string) {
    if (phase === 'cancelled' || phase === 'complete') return;
    trace.stop(); release();
    phase = 'cancelled'; show(reason); stop.hidden = true;
    observer.disconnect();
  }
  function checkView() {
    const current = readView();
    if (current.width !== initial.width || current.height !== initial.height || current.dpr !== initial.dpr
      || (buffer && (canvas.width !== buffer.width || canvas.height !== buffer.height))) {
      cancel('Viewport or pixel ratio changed. Reload at a fixed size.');
    }
  }
  const observer = new ResizeObserver(checkView);
  const blur = () => cancel('Window lost focus. Reload with the game in the foreground.');
  const visibility = () => { if (page.hidden) blur(); };
  observer.observe(host);
  win.addEventListener('blur', blur);
  page.addEventListener('visibilitychange', visibility);
  stop.addEventListener('click', () => cancel('Benchmark cancelled. Reload to try again.'));
  download.addEventListener('click', () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const anchor = page.createElement('a');
    anchor.href = url; anchor.download = 'openvice-npc-stress.json'; anchor.click();
    win.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  prepare();
  visibility();

  return {
    cancel,
    tick(time: number) {
      if (phase === 'complete' || phase === 'cancelled') return;
      if (page.hidden) { blur(); return; }
      checkView();
      if (!actors.length) return;
      since ??= time;
      const elapsed = time - since;
      if (phase === 'preparing') {
        const ready = art();
        if (ready.state === 'unavailable' || elapsed >= READY_LIMIT_MS) {
          cancel('Could not prepare all animated NPCs. No comparison was recorded.'); return;
        }
        if (ready.rigs === count() && ready.fallbacks === 0 && worldReady()) {
          phase = 'warmup'; since = time; animationStart = time; show(`Warming up ${label()}…`);
        }
      } else if (phase === 'warmup' && elapsed >= WARMUP_MS) {
        buffer ??= { width: canvas.width, height: canvas.height };
        trace.start(); phase = 'recording'; since = time; previous = time; intervals = [];
        show(`Measuring ${label()}…`);
      } else if (phase === 'recording') {
        const interval = time - previous!;
        if (interval > 0) intervals.push(interval);
        previous = time;
        if (elapsed >= SAMPLE_MS) { trace.stop(); phase = 'settling'; since = time; }
      } else if (phase === 'settling' && elapsed >= DRAIN_MS) {
        if (intervals.length < 2) { cancel('Too few frames were captured. Reload to try again.'); return; }
        const sample = trace.report();
        const run = summarizeRun(count(), intervals, sample);
        runs.push(run);
        result.textContent = runs.map((r, i) => `${r.npcs} NPCs${i === 3 ? ' (repeat)' : ''} · ${r.fps ?? 'n/a'} FPS · p95 ${r.intervalsMs?.p95 ?? 'n/a'} ms`).join('\n');
        if (++index < NPC_STRESS_ORDER.length) { prepare(); return; }
        phase = 'complete'; observer.disconnect(); release();
        const mean = (a: number, b: number) => (a + b) / 2;
        const baseline = mean(runs[0]!.intervalsMs!.mean, runs[3]!.intervalsMs!.mean);
        report = { format: 'openvice-npc-stress-v1', scene: 'downtown-civic-square', backend: sample.backend,
          quality: 'high', shadowsEnabled: sample.initialRenderSettings?.shadows ?? null,
          viewport: initial, drawingBuffer: buffer, camera: { target: NPC_STRESS_CENTER, distance: cameraDistance },
          warmupMs: WARMUP_MS, sampleMs: SAMPLE_MS, userAgent: win.navigator.userAgent, runs,
          baseline10MeanFrameMs: baseline,
          baseline10RepeatDeltaMs: runs[3]!.intervalsMs!.mean - runs[0]!.intervalsMs!.mean,
          deltaFromBaselineMs: [runs[1]!, runs[2]!].map(r => ({ npcs: r.npcs, meanFrameMs: r.intervalsMs!.mean - baseline })),
          notes: ['Uses normal resident models, independent animation mixers and the real exterior renderer, with deterministic motion. No resident AI, NPC collision, traffic or normal save.',
            'FPS is based on animation-frame callback intervals, not a count of presented frames.',
            'CPU submission and sparse GPU timestamp samples measure different things. Unavailable GPU samples are not zero.'] };
        show(`Comparison complete · ${sample.backend}`);
        stop.hidden = true; download.hidden = false;
      }
    },
    render(time: number) {
      if (animationStart === undefined) return;
      const seconds = (time - animationStart) / 1000;
      for (let i = 0; i < actors.length; i++) actors[i]!.move(npcStressPose(i, seconds));
    },
    dispose() {
      trace.stop(); release(); observer.disconnect();
      win.removeEventListener('blur', blur);
      page.removeEventListener('visibilitychange', visibility);
      panel.remove();
    },
  };
}
