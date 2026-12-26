import type { MainDrawCounts } from './drive-detail.ts';
import type { TileMeshPhase } from '../world/island.ts';
import { summarizeMilliseconds } from './index.ts';

export const TRACE_LIMITS = { milliseconds: 30_000, frames: 7_200, events: 4_096 } as const;
export type CpuKind = 'physics' | 'simulation' | 'view-preparation' | 'traffic' | 'residents-police' | 'streaming'
  | 'render-sync' | 'hud-minimap' | 'audio' | 'light-update' | 'shadow-fit' | 'render-submission'
  | 'main-pass-submission' | 'shadow-pass-submission' | 'scene-matrices' | 'actor-animation' | 'rain-effects' | 'shader-pipeline-submit';
export type EventKind = `chunk-mesh-${TileMeshPhase}` | 'chunk-mesh' | 'chunk-prepare' | 'chunk-activate' | 'chunk-unload' | 'collision-wait' | 'building-download'
  | 'building-decode' | 'building-prepare' | 'building-install' | 'vegetation-download' | 'vegetation-decode' | 'vegetation-install';
type GpuSample = { mainMs: number | null; mainPasses?: number; shadowPassMs: number | null; renderMs?: number; postProcessMs?: number | null; postPasses?: number; queueDoneMs?: number | null };
export type GpuTimingReason = 'available' | 'not-webgpu' | 'adapter-info-missing' | 'fallback-adapter'
  | 'software-adapter' | 'timestamp-query-missing' | 'timestamp-api-missing'
  | 'timer-extension-missing-or-context-lost' | 'rain-reflections' | 'not-checked' | 'unknown';
/** Why GPU timing is available or not, recorded with every trace report. */
export type GpuTimingDiagnostics = {
  available: boolean;
  reason: GpuTimingReason;
  adapter: {
    vendor: string | null; architecture: string | null; device: string | null;
    description: string | null; isFallbackAdapter: boolean | null;
  } | null;
  features: string[];
  timestampQuery: boolean | null;
};
/** Renderer-tracked live resource counts, sampled at the end of a captured frame. */
export type RenderCounters = {
  programs: number; geometries: number; textures: number; attributes: number;
  uniformBuffers: number; gpuBytes: number;
};
/** Static capture context: what build/device/flags produced this trace. */
export type TraceContext = {
  build: string;
  userAgent: string;
  device: {
    platform: string | null; hardwareConcurrency: number | null;
    deviceMemoryGb: number | null; maxTouchPoints: number | null;
    screenWidth: number | null; screenHeight: number | null; devicePixelRatio: number | null;
  };
  flags: Record<string, string | boolean | number | null>;
};
/** Per-frame feature/world state, so A/B captures stay distinguishable. */
export type TraceFrameState = {
  wireframe: boolean;
  bubble: { enabled: boolean; occluded: boolean; strength: number };
  tracks: { tier: string; feetSpawned: number; tyresSpawned: number } | null;
  ssr: 'active' | 'idle' | 'off';
  weather: { precipitation: number; asphaltWetness: number };
  phase: string | null;
  position: { x: number; y: number; z: number };
  seated: boolean;
  driving: boolean;
};
/** Live load counters, sampled at 1 Hz so frame tail correlates with load. */
export type TraceCounts = {
  activeTiles: number; residents: number; trafficVehicles: number;
  marketCast: number; tracksActive: number;
};
type TraceFrame = {
  index: number; startMs: number; nextFrameMs: number | null;
  cpuMs: Partial<Record<CpuKind, number>>; collisionWait: boolean; triangles: number | null; drawCalls: number | null;
  gpuMs: GpuSample | null; quality: string;
  passDrawCalls?: Partial<Record<'main' | 'shadow' | 'other', number>>;
  driveStep?: number;
  submittedMain?: MainDrawCounts;
  /** Fixed simulation steps executed for this frame; null when not sampled. */
  fixedSteps: number | null;
  /** Simulation debt left in the accumulator after this frame, in milliseconds. */
  stepBacklogMs: number | null;
  /** True when the per-frame step cap stopped catch-up with debt remaining. */
  stepCapHit: boolean;
  /** First-use program/pipeline calls and material builds counted in this frame. */
  pipelineCalls: number; materialBuilds: number;
  /** Why the game requested a timed shadow refresh, not whether the map changed. */
  shadowRefreshRequest: ShadowRefreshRequest | null;
  /**
   * Render submission not attributed to the main pass, shadow pass or world
   * matrix traversal (output/auxiliary passes and renderer setup). Derived
   * at frame end; null when render submission was not sampled.
   */
  otherSubmissionMs: number | null;
  /** Live renderer resource counts at frame end; null when not sampled. */
  renderCounters: RenderCounters | null;
  /**
   * Change in live resource counts since the previous sampled frame end.
   * Includes resources created by streaming between renders, so a positive
   * delta marks new uploads becoming live around this frame, not binding
   * time. Null for the first sampled frame and after a recording gap.
   */
  renderCounterDeltas: RenderCounters | null;
  /** Feature/world state for this frame; null when not sampled. */
  state: TraceFrameState | null;
  /** 1 Hz load counters; null on frames between samples. */
  counts: TraceCounts | null;
};
export type ShadowRefreshRequest = 'invalidated-or-refit' | 'interval-only';
export type MaterialPass = 'main' | 'shadow' | 'other';
export type MaterialBuild = {
  pass: MaterialPass; cacheKey: number; objectId: number; objectType: string; assetId: string | null;
  objectName: string | null; subjectId: string | null; materialId: number; materialType: string;
  materialName: string | null; materialVersion: number; objectSpecific: boolean | null; failed: boolean;
};
type TimedEventKind = EventKind | 'material-prepare';
type TraceEvent = { kind: TimedEventKind; id: string; startMs: number; durationMs: number | null } | ({
  kind: 'material-build'; id: string; startMs: number; durationMs: number; frameIndex: number;
  occurrence: 'first-in-capture' | 'same-object' | 'different-object';
} & MaterialBuild);
type Span = { start: number; generation: number };
const safe = (time: number) => Number.isFinite(time) && time >= 0;
const ms = (time: number) => Math.round(time * 1000) / 1000;

export function frameSummary(intervals: readonly number[]) {
  return { ...summarizeMilliseconds(intervals),
    over16_7ms: intervals.filter(time => time > 1_000 / 60).length,
    over33_3ms: intervals.filter(time => time > 1_000 / 30).length };
}

export function createPerformanceTrace(backend: 'webgpu' | 'webgl2', gpuAvailable: boolean, now = () => performance.now(),
  gpuDiagnostics: GpuTimingDiagnostics | null = null) {
  let recordingLimit: number = TRACE_LIMITS.milliseconds;
  let recording = false, started = 0, finished = 0, generation = 0, dropped = 0;
  let frames: TraceFrame[] = [], events: TraceEvent[] = [], current: TraceFrame | undefined;
  const builtObjects = new Map<number, Set<number>>();
  let previousCallback: number | undefined, waiting = false;
  let previousCounters: RenderCounters | null = null;
  let settings: { cssWidth: number; cssHeight: number; pixelRatio: number; shadows: boolean; zoomPercent?: number } | null = null;
  let context: TraceContext | null = null;
  function cpuElapsed(kind: CpuKind, elapsed: number) {
    if (current && safe(elapsed)) current.cpuMs[kind] = ms((current.cpuMs[kind] ?? 0) + elapsed);
  }
  function stop() {
    if (!recording) return;
    finished = now();
    recording = false;
    builtObjects.clear();
    current = undefined;
    previousCallback = undefined;
  }
  return {
    active: () => recording,
    hasFrame: () => current !== undefined,
    started: () => generation > 0,
    generation: () => generation,
    start(limitMs: number = TRACE_LIMITS.milliseconds) {
      recordingLimit = limitMs;
      generation++;
      builtObjects.clear();
      frames = []; events = []; dropped = 0; settings = null; started = now(); finished = started;
      current = undefined; previousCallback = undefined; waiting = false; previousCounters = null;
      recording = true;
    },
    stop,
    /** Close the last sampled callback interval without recording work from the settling frame. */
    stopAtCallback(time: number) {
      if (!recording) return;
      const last = frames.at(-1);
      if (last && previousCallback !== undefined && safe(time - previousCallback)) last.nextFrameMs = ms(time - previousCallback);
      stop();
    },
    captureSettings(value: NonNullable<typeof settings>) { settings ??= value; },
    /** Record build/device/flags once; later calls keep the first capture. */
    captureContext(value: TraceContext) { context ??= value; },
    /** Attach feature/world state to the current frame. */
    frameState(value: TraceFrameState) {
      if (!current) return;
      current.state = { ...value,
        bubble: { ...value.bubble, strength: ms(value.bubble.strength) },
        weather: { precipitation: ms(value.weather.precipitation), asphaltWetness: ms(value.weather.asphaltWetness) },
        position: { x: ms(value.position.x), y: ms(value.position.y), z: ms(value.position.z) } };
    },
    /** Attach 1 Hz load counters to the current frame. */
    frameCounts(value: TraceCounts) { if (current) current.counts = { ...value }; },
    gap() { previousCallback = undefined; waiting = false; previousCounters = null; },
    span(): Span | undefined { return recording ? { start: now(), generation } : undefined; },
    event(kind: TimedEventKind, id: string, span?: Span) {
      if (!recording || (span && span.generation !== generation)) return;
      if (events.length === TRACE_LIMITS.events) { dropped++; return; }
      const end = now(), start = span?.start ?? end;
      events.push({ kind, id, startMs: ms(start - started), durationMs: span ? ms(Math.max(0, end - start)) : null });
    },
    materialBuild(span: Span, end: number, build: MaterialBuild) {
      if (!current || span.generation !== generation || !safe(end - span.start)) return;
      current.materialBuilds++;
      if (events.length === TRACE_LIMITS.events) { dropped++; return; }
      const objects = builtObjects.get(build.cacheKey);
      const occurrence = !objects ? 'first-in-capture' : objects.has(build.objectId) ? 'same-object' : 'different-object';
      if (objects) objects.add(build.objectId);
      else builtObjects.set(build.cacheKey, new Set([build.objectId]));
      events.push({ ...build, kind: 'material-build', id: build.assetId ?? build.subjectId ?? build.objectType,
        startMs: ms(span.start - started), durationMs: ms(end - span.start), frameIndex: current.index, occurrence });
    },
    beginFrame(time: number, quality: string) {
      if (!recording) return;
      const at = now();
      const last = frames.at(-1);
      const interval = previousCallback === undefined ? null : time - previousCallback;
      if (last && interval !== null && safe(interval)) last.nextFrameMs = ms(interval);
      if (at - started >= recordingLimit || frames.length >= TRACE_LIMITS.frames) { stop(); return; }
      previousCallback = time;
      current = { index: frames.length, startMs: ms(at - started), nextFrameMs: null, cpuMs: {},
        collisionWait: false, triangles: null, drawCalls: null, gpuMs: null, quality,
        fixedSteps: null, stepBacklogMs: null, stepCapHit: false, pipelineCalls: 0, materialBuilds: 0,
        otherSubmissionMs: null, renderCounters: null, renderCounterDeltas: null, shadowRefreshRequest: null, state: null, counts: null };
      frames.push(current);
    },
    /** Record the fixed-step clock outcome for the current frame. */
    fixedSteps(steps: number, backlogMs: number, capHit: boolean) {
      if (!current || !Number.isFinite(steps) || steps < 0 || !safe(backlogMs)) return;
      current.fixedSteps = Math.floor(steps);
      current.stepBacklogMs = ms(backlogMs);
      current.stepCapHit = capHit;
    },
    captureDriveStep(step: number) { if (current) current.driveStep = step; },
    driveDetailActive: () => current?.driveStep !== undefined,
    /** Draw-group counting hooks every draw; sample it like GPU timing
     * (every 8th frame), except drive benches which count every frame. */
    drawGroupsActive: () => current !== undefined
      && (current.driveStep !== undefined || current.index % 8 === 0),
    setSubmittedMain(counts: MainDrawCounts) { if (current) current.submittedMain = counts; },
    /** Count one outermost first-use program/pipeline call in the current frame. */
    pipelineCall() { if (current) current.pipelineCalls++; },
    shadowRefresh(request: ShadowRefreshRequest) { if (current) current.shadowRefreshRequest = request; },
    endFrame(triangles: number, drawCalls: number, quality?: string, counters?: RenderCounters) {
      if (current) {
        current.triangles = triangles; current.drawCalls = drawCalls;
        if (quality) current.quality = quality;
        const cpu = current.cpuMs;
        if (cpu['render-submission'] !== undefined) {
          current.otherSubmissionMs = ms(Math.max(0, cpu['render-submission']
            - (cpu['main-pass-submission'] ?? 0) - (cpu['shadow-pass-submission'] ?? 0)
            - (cpu['scene-matrices'] ?? 0)));
        }
        if (counters) {
          current.renderCounters = counters;
          if (previousCounters) {
            current.renderCounterDeltas = {
              programs: counters.programs - previousCounters.programs,
              geometries: counters.geometries - previousCounters.geometries,
              textures: counters.textures - previousCounters.textures,
              attributes: counters.attributes - previousCounters.attributes,
              uniformBuffers: counters.uniformBuffers - previousCounters.uniformBuffers,
              gpuBytes: counters.gpuBytes - previousCounters.gpuBytes,
            };
          }
          previousCounters = counters;
        }
      }
      current = undefined;
    },
    passDrawCalls(pass: 'main' | 'shadow' | 'other', count: number) {
      if (!current || !safe(count)) return;
      const draws = current.passDrawCalls ??= {};
      draws[pass] = (draws[pass] ?? 0) + count;
    },
    cpuElapsed,
    cpu(kind: CpuKind, start: number) {
      if (current) cpuElapsed(kind, Math.max(0, now() - start));
    },
    setGpuAvailable(value: boolean) { gpuAvailable = value; },
    setGpuDiagnostics(value: GpuTimingDiagnostics) { gpuDiagnostics = value; gpuAvailable = value.available; },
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
      const stepped = frames.filter(frame => frame.fixedSteps !== null);
      const shadowFrames = frames.filter(frame => frame.cpuMs['shadow-pass-submission'] !== undefined);
      return { schema: 2, backend, context, initialRenderSettings: settings, recording, elapsedMs: ms((recording ? now() : finished) - started), budgetsMs: [1000 / 60, 1000 / 30],
        intervalsMs: frameSummary(intervals), droppedEvents: dropped,
        simulation: {
          sampledFrames: stepped.length,
          totalFixedSteps: stepped.reduce((sum, frame) => sum + (frame.fixedSteps ?? 0), 0),
          maxFixedStepsPerFrame: stepped.reduce((max, frame) => Math.max(max, frame.fixedSteps ?? 0), 0),
          stepCapHitFrames: stepped.filter(frame => frame.stepCapHit).length,
          maxStepBacklogMs: stepped.reduce((max, frame) => Math.max(max, frame.stepBacklogMs ?? 0), 0),
        },
        shadowRefreshes: {
          framesWithShadowPass: shadowFrames.length,
          invalidatedOrRefit: shadowFrames.filter(frame => frame.shadowRefreshRequest === 'invalidated-or-refit').length,
          intervalOnly: shadowFrames.filter(frame => frame.shadowRefreshRequest === 'interval-only').length,
          noTimedRequest: shadowFrames.filter(frame => frame.shadowRefreshRequest === null).length,
        },
        gpuTiming: { status: frames.some(frame => frame.gpuMs !== null) ? 'sampled' : gpuAvailable ? 'no-valid-samples' : 'unavailable',
          reason: gpuDiagnostics?.reason ?? (gpuAvailable ? 'available' : 'unknown'),
          adapter: gpuDiagnostics?.adapter ?? null,
          features: gpuDiagnostics?.features ?? [],
          timestampQuery: gpuDiagnostics?.timestampQuery ?? null,
          scope: backend === 'webgl2'
            ? 'Sparse WebGL 2 whole-render elapsed queries (renderMs), including nested passes. Not CPU time.'
            : 'Sparse WebGPU render-pass timestamps (mainMs and shadowPassMs), not CPU submission. queueDoneMs is the wall-clock wait from submit end until the GPU queue drained, including queue backlog.' },
        frames, events: [...events].sort((a, b) => a.startMs - b.startMs),
        notes: ['nextFrameMs is time until the next animation callback, not the sum of systems.',
          'CPU spans measure elapsed call time, including possible driver waits. Nested spans overlap; do not sum them.',
          'audio is the per-step audio update block (engines, footsteps, traffic voices, horns, siren, ambience loops), nested inside simulation; one-shot play calls elsewhere in the step stay in simulation.',
          'view-preparation wraps traffic, residents-police and streaming sub-spans plus unattributed camera/event work; streaming is tile streaming only. render-sync is visual sync before scene submission (actor-animation and rain-effects nest inside); hud-minimap is DOM/minimap work after submission.',
      'chunk-mesh-* events split synchronous mesh generation. chunk-prepare is elapsed preparation wait (including delivery), not main-thread CPU time.',
          'Main and shadow submission exclude nested renders and world matrix updates. Output and other setup remain in render-submission.',
          'Actor animation covers player pose and rendered resident/wildlife batches. Shader pipeline submission measures first-use WebGL program/pipeline calls, not exact driver compilation.',
          'Material builds time synchronous Three.js CPU node construction, not GPU work or driver compilation; they overlap render submission.',
          'Material cache keys and live object IDs are local to the capture. A repeated key does not prove cache eviction.',
          'fixedSteps counts simulation steps executed for the frame; stepBacklogMs is accumulator debt left afterwards and stepCapHit marks frames where the step cap stopped catch-up. A late first frame followed by high fixedSteps indicates catch-up amplification, not its cause.',
          'otherSubmissionMs is render-submission minus main-pass, shadow-pass and scene-matrices spans; pipeline and material-build spans remain inside their pass spans and are counted by pipelineCalls/materialBuilds.',
          'renderCounters are renderer-tracked live resource counts at frame end; renderCounterDeltas compare against the previous sampled frame end and include streaming installs between renders. They mark new uploads becoming live, not binding or upload time.',
          'passDrawCalls counts submitted draws by main/shadow/other pass, excluding nested passes. Other covers SSR, composite and upscaling passes. An absent shadow value means no sampled shadow pass.',
          'Puddle SSR frames (state.ssr=active): mainMs is the beauty pass, postProcessMs sums the SSR and composite passes (postPasses counts them); both are sparse GPU samples like the direct path.',
          'counts carries 1 Hz load counters (active tiles, residents, traffic vehicles, market cast, live track segments) on sampled frames only; null between samples, carry the last sample forward when correlating.',
          'submittedMain groups main-pass draws/triangles by material class (surfaceShader, blended, cutout, skinned, instanced, otherOpaque), sampled every 8th frame like GPU timing; drive benches count every frame. Absent means not sampled, not zero. Group totals are submitted work, not per-group GPU time.',
          'Wireframe view draws the world twice: mainMs sums both passes (mainPasses=2), and frame triangles/drawCalls sum face+line passes; state.wireframe marks those frames.',
          'Missing timings are not measured zero.',
          'material-prepare is elapsed async preparation time, including yields, not CPU or GPU time.',
          'Shadow refresh counts cover frames with an observed shadow submission. Interval-only passes are an upper bound for auditing possible reuse of timed requests, not evidence that caster poses or map contents were unchanged. No shadow pass is skipped.',
          'Download and decode are elapsed, including async waiting; building-prepare covers synchronous geometry/finish work before optional material preparation, install events are synchronous CPU work.',
          'A recording includes only operations started and completed while it was active.',
          'Schema 2 adds context (build, user agent, device, flags) and per-frame state (wireframe, bubble, tracks, SSR, weather, phase, position, seated/driving); schema 1 fields are unchanged.'] };
    },
  };
}

export type PerformanceTrace = ReturnType<typeof createPerformanceTrace>;
export type ModelTracer = Pick<PerformanceTrace, 'span' | 'event'>;
