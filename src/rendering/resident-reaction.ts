export type ResidentReaction = { readonly stage: 'fall' | 'get-up'; readonly progress: number };

export interface ReactionArtPose {
  readonly pitch: number;
  readonly offset: number;
  readonly lift: number;
  readonly brace: number;
  readonly crouch: number;
}

const RAD = Math.PI / 180;
const stand = [0, 0, 0, 0] as const;
const down = [88, .04, .28, .36] as const;
const fall = [[0, stand], [.20, [14, -.06, 1, .25]], [.57, [61, .03, .86, .32]],
  [.86, [92, .025, .48, .54]], [1, down]] as const;
const rise = [[0, down], [.32, [54, -.26, .8, .91]], [.67, [20, -.31, .54, .85]], [1, stand]] as const;
// Approximate floor contact for the registered resident rig's authored proportions.
const settleFall = [[0,0],[.20,.115],[.35,.13],[.55,.005],[.72,-.13],[.86,-.275],[1,-.28]] as const;
const settleRise = [[0,-.28],[.20,.18],[.35,.31],[.55,.34],[.72,.31],[.86,.16],[1,0]] as const;

function groundCorrection(stage: ResidentReaction['stage'], progress:number):number {
  const keys = stage === 'fall' ? settleFall : settleRise;
  let i=1;
  while(i<keys.length-1 && progress>keys[i]![0]) i++;
  const [a,y]=keys[i-1]!,[b,z]=keys[i]!;
  return y + (z-y)*(progress-a)/(b-a);
}

/** An unbent capsule with a 0.22 m radius and 0.54 m half-height cylinder. */
export function reactionCapsuleLift(pitch:number):number {
  const upright=Math.cos(pitch);
  return .22 + .54*Math.abs(upright) - .76*upright;
}

/** A fixed-clock pose, shared by ordinary falls and displaced drivers. */
export function sampleResidentReaction(reaction: ResidentReaction): ReactionArtPose {
  const keys = reaction.stage === 'fall' ? fall : rise;
  const progress = Number.isFinite(reaction.progress) ? Math.max(0, Math.min(1, reaction.progress)) : 0;
  let i = 1;
  while (i < keys.length - 1 && progress > keys[i]![0]) i++;
  const [start, a] = keys[i - 1]!, [end, b] = keys[i]!;
  const t = (progress - start) / (end - start), eased = t * t * (3 - 2 * t);
  const mix = (axis: 0 | 1 | 2 | 3) => a[axis] + (b[axis] - a[axis]) * eased;
  const pitch = mix(0) * RAD;
  // Pivot around the body's approximate center to keep the visual over its gameplay anchor.
  return { pitch, offset: .79 * Math.sin(pitch), lift: .79 * (1 - Math.cos(pitch)) + mix(1) + groundCorrection(reaction.stage,progress),
    brace: mix(2), crouch: mix(3) };
}
