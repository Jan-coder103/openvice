import { summarizeMilliseconds } from './index.ts';
import { DRIVE_STEPS } from './resolution-route.ts';
import type { PerformanceTrace } from './trace.ts';

export const MAIN_DRAW_GROUPS = ['surfaceShader', 'blended', 'cutout', 'skinned', 'instanced', 'otherOpaque'] as const;
export type MainDrawGroup = typeof MAIN_DRAW_GROUPS[number];
export type MainDrawCounts = Partial<Record<MainDrawGroup, { draws: number; triangles: number }>>;
type Trace = ReturnType<PerformanceTrace['report']>;
type Frame = Trace['frames'][number];
type Event = Trace['events'][number];
type DriveRun = { scale: number; fsr?: boolean; frames: Frame[]; events: Event[];
  route?: { checkpoints: readonly { x: number; z: number; speed: number }[] } };
const nums = (values: (number | null | undefined)[]) => values.filter((x): x is number => x != null);
const segmentSteps = 60;

/** Main-pass GPU time belongs to the whole pass. Group totals are submitted work, not GPU timings. */
export function buildDriveDetail(runs: readonly DriveRun[]) {
  const withRun = runs.map((r, i) => {
    const eventsByFrame = new Map<number, Event[]>();
    let cursor = 0;
    for (const event of r.events) {
      if (event.kind !== 'material-build' && !['chunk-mesh', 'chunk-activate', 'collision-wait'].includes(event.kind)) continue;
      while (cursor + 1 < r.frames.length && r.frames[cursor + 1]!.startMs <= event.startMs) cursor++;
      const index = event.kind === 'material-build' ? event.frameIndex : r.frames[cursor]?.index;
      if (index === undefined) continue;
      const events = eventsByFrame.get(index) ?? [];
      events.push(event); eventsByFrame.set(index, events);
    }
    return { scale: r.scale, fsr: !!r.fsr, frames: r.frames.flatMap(frame => frame.driveStep === undefined ? [] : [{
      frame, run: i + 1, step: frame.driveStep, events: eventsByFrame.get(frame.index) ?? [],
      nextEntryGapMs: r.frames[frame.index + 1] ? Math.round((r.frames[frame.index + 1]!.startMs - frame.startMs) * 1000) / 1000 : null,
    }]) };
  });
  const variants: {scale: number; fsr?: boolean}[] = runs.some(r => r.fsr)
    ? [...new Map(runs.map(r => [`${r.scale}:${!!r.fsr}`, {scale: r.scale, fsr: !!r.fsr}])).values()]
    : [{scale: 1}, {scale: .75}];
  return variants.map(({scale, fsr}) => {
    const match = (r: {scale: number; fsr?: boolean}) => r.scale === scale && !!r.fsr === !!fsr;
    const frames = withRun.filter(match).flatMap(r => r.frames);
    const checkpoints = runs.find(match)?.route?.checkpoints;
    const slowest = (read: (f: Frame) => number | null | undefined) => frames
      .filter(({ frame }) => read(frame) != null)
      .sort((a, b) => read(b.frame)! - read(a.frame)!).slice(0, 8)
      .map(({ frame, run, step, events, nextEntryGapMs }) => ({
        run, step, frame: frame.index, startMs: frame.startMs, nextFrameMs: frame.nextFrameMs, nextEntryGapMs,
        gpuMs: frame.gpuMs, cpuMs: frame.cpuMs, mainDraws: frame.passDrawCalls?.main ?? null,
        submittedMain: frame.submittedMain ?? null, collisionWait: frame.collisionWait,
        events: events.slice(0, 8).map(e => ({ kind: e.kind, id: e.id, durationMs: e.durationMs })),
      }));
    const sections = Array.from({ length: DRIVE_STEPS / segmentSteps }, (_, i) => {
      const firstStep = i * segmentSteps + 1, lastStep = firstStep + segmentSteps - 1;
      const segment = frames.filter(f => (i === 0 || f.step >= firstStep) && f.step <= lastStep).map(f => f.frame);
      const counted = segment.filter(f => f.submittedMain !== undefined);
      const grouped = counted.length
        ? Object.fromEntries(MAIN_DRAW_GROUPS.map(key => [key, {
          draws: summarizeMilliseconds(counted.map(f => f.submittedMain?.[key]?.draws ?? 0)),
          triangles: summarizeMilliseconds(counted.map(f => f.submittedMain?.[key]?.triangles ?? 0)),
        }])) : null;
      return {
        firstStep, lastStep, from: checkpoints?.[i] ?? null, to: checkpoints?.[i + 1] ?? null, frames: segment.length,
        gpuMainMs: summarizeMilliseconds(nums(segment.map(f => f.gpuMs?.mainMs))),
        gpuShadowMs: summarizeMilliseconds(nums(segment.map(f => f.gpuMs?.shadowPassMs))),
        gpuWholeRenderMs: summarizeMilliseconds(nums(segment.map(f => f.gpuMs?.renderMs))),
        queueCompletionWallMs: summarizeMilliseconds(nums(segment.map(f => f.gpuMs?.queueDoneMs))),
        callbackIntervalMs: summarizeMilliseconds(nums(segment.map(f => f.nextFrameMs))),
        cpuMainSubmissionMs: summarizeMilliseconds(nums(segment.map(f => f.cpuMs['main-pass-submission']))),
        cpuStreamingMs: summarizeMilliseconds(nums(segment.map(f => f.cpuMs.streaming))),
        cpuSimulationMs: summarizeMilliseconds(nums(segment.map(f => f.cpuMs.simulation))),
        mainDraws: summarizeMilliseconds(nums(segment.map(f => f.passDrawCalls?.main))),
        countedMainFrames: counted.length, submittedMain: grouped,
        fullyAccountedMainFrames: counted.filter(f => f.passDrawCalls?.main !== undefined
          && Object.values(f.submittedMain!).reduce((total, g) => total + g.draws, 0) === f.passDrawCalls.main).length,
        collisionWaitFrames: segment.filter(f => f.collisionWait).length,
      };
    });
    return { scale, ...(fsr !== undefined ? {fsr} : {}), sections, slowestMainGpuFrames: slowest(f => f.gpuMs?.mainMs),
      longestCallbackIntervals: slowest(f => f.nextFrameMs) };
  });
}
