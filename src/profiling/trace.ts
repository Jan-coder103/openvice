import { summarizeMilliseconds } from './index.ts';

export const TRACE_LIMITS = { milliseconds: 30_000, frames: 7_200, events: 4_096 } as const;
export type CpuKind = 'physics' | 'simulation' | 'streaming' | 'light-update' | 'shadow-fit' | 'render-submission';
export type EventKind = 'chunk-mesh' | 'chunk-activate' | 'chunk-unload' | 'collision-wait' | 'building-download'
  | 'building-decode' | 'building-install' | 'vegetation-download' | 'vegetation-decode' | 'vegetation-install';
type GpuSample = { mainMs: number | null; shadowPassMs: number | null };
type TraceFrame = {
  index: number; startMs: number; nextFrameMs: number | null;
  cpuMs: Partial<Record<CpuKind, number>>; collisionWait: boolean; triangles: number | null; drawCalls: number | null;
  gpuMs: GpuSample | null; quality: string;
};
type TraceEvent = { kind: EventKind; id: string; startMs: number; durationMs: number | null };
type Span = { start: number; generation: number };
const safe = (time: number) => Number.isFinite(time) && time >= 0;
const ms = (time: number) => Math.round(time * 1000) / 1000;

export function frameSummary(intervals: readonly number[]) {
  return { ...summarizeMilliseconds(intervals),
    over16_7ms: intervals.filter(time => time > 1_000 / 60).length,
    over33_3ms: intervals.filter(time => time > 1_000 / 30).length };
}

export function createPerformanceTrace(backend: 'webgpu' | 'webgl2', gpuAvailable: boolean, now = () => performance.now()) {
  let recording = false, started = 0, finished = 0, generation = 0, dropped = 0;
  let frames: TraceFrame[] = [], events: TraceEvent[] = [], current: TraceFrame | undefined;
  let previousCallback: number | undefined, waiting = false;
  let settings: { cssWidth: number; cssHeight: number; pixelRatio: number; shadows: boolean; zoomPercent?: number } | null = null;
  function stop() {
    if (!recording) return;
    finished = now();
    recording = false;
    current = undefined;
    previousCallback = undefined;
  }
  return {
    active: () => recording,
    started: () => generation > 0,
    start() {
      generation++;
      frames = []; events = []; dropped = 0; settings = null; started = now(); finished = started;
      current = undefined; previousCallback = undefined; waiting = false;
      recording = true;
    },
    stop,
    captureSettings(value: NonNullable<typeof settings>) { settings ??= value; },
    gap() { previousCallback = undefined; waiting = false; },
    span(): Span | undefined { return recording ? { start: now(), generation } : undefined; },
    event(kind: EventKind, id: string, span?: Span) {
      if (!recording || (span && span.generation !== generation)) return;
      if (events.length === TRACE_LIMITS.events) { dropped++; return; }
      const end = now(), start = span?.start ?? end;
      events.push({ kind, id, startMs: ms(start - started), durationMs: span ? ms(Math.max(0, end - start)) : null });
    },
    beginFrame(time: number, quality: string) {
      if (!recording) return;
      const at = now();
      const last = frames.at(-1);
      const interval = previousCallback === undefined ? null : time - previousCallback;
      if (last && interval !== null && safe(interval)) last.nextFrameMs = ms(interval);
      if (at - started >= TRACE_LIMITS.milliseconds || frames.length >= TRACE_LIMITS.frames) { stop(); return; }
      previousCallback = time;
      current = { index: frames.length, startMs: ms(at - started), nextFrameMs: null, cpuMs: {},
        collisionWait: false, triangles: null, drawCalls: null, gpuMs: null, quality };
      frames.push(current);
    },
    endFrame(triangles: number, drawCalls: number, quality?: string) {
      if (current) {
        current.triangles = triangles; current.drawCalls = drawCalls;
        if (quality) current.quality = quality;
      }
      current = undefined;
    },
    cpu(kind: CpuKind, start: number) {
      if (current) current.cpuMs[kind] = ms((current.cpuMs[kind] ?? 0) + Math.max(0, now() - start));
    },
    collisionWait(blocked: boolean) {
      if (!current) return;
      current.collisionWait ||= blocked;
      if (blocked && !waiting) this.event('collision-wait', 'terrain');
      waiting = blocked;
    },
    gpuSink(): ((sample: GpuSample) => void) | undefined {
      if (!current) return;
      const frame = current, version = generation;
      return sample => { if (version === generation) frame.gpuMs = sample; };
    },
    report() {
      const intervals = frames.flatMap(frame => frame.nextFrameMs === null ? [] : [frame.nextFrameMs]);
      return { schema: 1, backend, initialRenderSettings: settings, recording, elapsedMs: ms((recording ? now() : finished) - started), budgetsMs: [1000 / 60, 1000 / 30],
        intervalsMs: frameSummary(intervals), droppedEvents: dropped,
        gpuTiming: { status: !gpuAvailable ? 'unavailable' : frames.some(frame => frame.gpuMs !== null) ? 'sampled' : 'no-valid-samples',
          scope: 'Sparse render-pass timestamps, not CPU submission. Null is not a measured zero.' },
        frames, events: [...events].sort((a, b) => a.startMs - b.startMs),
        notes: ['nextFrameMs is time until the next animation callback, not the sum of systems.',
          'CPU spans overlap when nested (physics inside simulation; chunk work inside streaming; shadow fit inside submission caller).',
          'Download and decode are elapsed, including async waiting; install events are synchronous CPU work.',
          'A recording includes only operations started and completed while it was active.'] };
    },
  };
}

export type PerformanceTrace = ReturnType<typeof createPerformanceTrace>;
export type ModelTracer = Pick<PerformanceTrace, 'span' | 'event'>;
