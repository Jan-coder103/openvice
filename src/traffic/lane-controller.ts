/**
 * Neutral lane-traffic brain shared by the original world (physics
 * bodies, src/traffic/residency.ts) and Custom Map play (kinematic
 * bodies, src/editor/city-traffic.ts). Body type is an adapter
 * detail: adapters supply lane geometry as data (pose, direction,
 * progress, stop positions, obstacles) plus hooks (signal/junction
 * permission, corridor clearance, maneuver planning), and this core
 * owns every driving decision — cruise/gap/gate/yield/stop speed
 * profile, honk detection, bypass/recovery timing, maneuver speed
 * and steering, lane-boundary advance. There is no second traffic
 * implementation; a behaviour change here changes both runtimes.
 */

/** Planned stops and early obstacle braking; cut-ins may use the hard rate. */
export const TRAFFIC_NORMAL_DECEL = 3;
export const TRAFFIC_HARD_DECEL = 4.5;
export const TRAFFIC_DETECTION_DISTANCE = 34;
/** Blocked time before a bypass is planned; honking covers the wait. */
export const BYPASS_WAIT = 5;
export const MANEUVER_RETRY = 1.5;
/** Lateral displacement from the lane centre that counts as displaced. */
export const REJOIN_DISTANCE = 2.8;

export type LanePoint = { readonly x: number; readonly z: number };
export type LaneDirection = { readonly dx: number; readonly dz: number };
/**
 * One obstacle in the driving corridor. `honk` marks the player and
 * driven vehicles (the only obstacles that provoke honking and a
 * bypass around a large footprint); `small` marks a pedestrian-sized
 * blocker that may be passed. `yaw` orients the footprint; without
 * it the footprint is aligned to the lane direction.
 */
export type LaneObstacle = LanePoint & {
  readonly halfWidth: number; readonly halfLength: number;
  readonly yaw?: number; readonly honk?: boolean; readonly small?: boolean;
  readonly vx?: number; readonly vz?: number;
  /** Centre height and vertical half extent; adapters must not
   * flatten a bridge deck and the road under it into one plane. */
  readonly y?: number; readonly halfHeight?: number;
};

/** Painted stop line sits this far before the conflict entry. */
export const JUNCTION_STOP_GAP = .5;
/**
 * Centre stop position before a gate's conflict entry (`gate.enter`
 * in both runtimes): the historic 3.4 m for ordinary cars, farther
 * back for long vehicles so the front bumper stays behind the
 * painted line instead of inside the junction box.
 */
export const gateStopOffset = (halfLength: number) =>
  Math.max(3.4, halfLength + JUNCTION_STOP_GAP);

/**
 * Distance from a lane end (approach, sign -1) or lane start (exit,
 * sign +1) to the edge of the junction conflict footprint: the
 * farthest point along the lane still inside any crossing road's
 * carriageway strip. Adapters supply the incident carriageway
 * strips as data; the geometry is shared. Near-parallel strips are
 * the own road's continuation and never define the footprint.
 */
export function conflictStripDistance(point: LanePoint, dir: LaneDirection,
    node: LanePoint,
    strips: readonly { readonly dx: number; readonly dz: number;
      readonly halfWidth: number }[],
    sign: -1 | 1): number {
  let distance = 0;
  for (const strip of strips) {
    const cross = strip.dx * dir.dz - strip.dz * dir.dx;
    if (Math.abs(cross) < .2) continue;
    const c0 = strip.dx * (point.z - node.z) - strip.dz * (point.x - node.x);
    const rate = sign * cross;
    const lo = (-strip.halfWidth - c0) / rate;
    const hi = (strip.halfWidth - c0) / rate;
    distance = Math.max(distance, Math.min(lo, hi) < 0 && Math.max(lo, hi) < 0
      ? 0 : Math.max(lo, hi));
  }
  return distance;
}

/** True when two centre heights cannot physically touch. */
export function heightSeparated(ownY: number | undefined,
    ownHalfHeight: number | undefined, obstacle: LaneObstacle): boolean {
  return ownY !== undefined && obstacle.y !== undefined
    && Math.abs(ownY - obstacle.y)
      >= (ownHalfHeight ?? .9) + (obstacle.halfHeight ?? .9) - .02;
}

export type OrientedBox = LanePoint & {
  readonly yaw: number; readonly halfWidth: number;
  readonly halfLength: number;
  readonly y?: number; readonly halfHeight?: number;
};
/**
 * Exact oriented-footprint penetration (SAT), 0 when separated or
 * height-separated. `margin` expands the first box. This is the
 * physical clearance both runtimes validate movement against; a
 * lane-aligned approximation is never substituted for a real yaw.
 */
export function boxPenetration(a: OrientedBox, b: OrientedBox,
    margin = 0): number {
  if (heightSeparated(a.y, a.halfHeight, b)) return 0;
  const reach = Math.hypot(a.halfWidth + margin, a.halfLength + margin)
    + Math.hypot(b.halfWidth, b.halfLength);
  if (Math.hypot(b.x - a.x, b.z - a.z) > reach) return 0;
  const axes = [
    [Math.sin(a.yaw), Math.cos(a.yaw)], [Math.cos(a.yaw), -Math.sin(a.yaw)],
    [Math.sin(b.yaw), Math.cos(b.yaw)], [Math.cos(b.yaw), -Math.sin(b.yaw)],
  ] as const;
  let penetration = Infinity;
  for (const [ax, az] of axes) {
    const distance = Math.abs((b.x - a.x) * ax + (b.z - a.z) * az);
    const reachA = (a.halfLength + margin)
        * Math.abs(Math.sin(a.yaw) * ax + Math.cos(a.yaw) * az)
      + (a.halfWidth + margin)
        * Math.abs(Math.cos(a.yaw) * ax - Math.sin(a.yaw) * az);
    const reachB = b.halfLength
        * Math.abs(Math.sin(b.yaw) * ax + Math.cos(b.yaw) * az)
      + b.halfWidth * Math.abs(Math.cos(b.yaw) * ax - Math.sin(b.yaw) * az);
    penetration = Math.min(penetration, reachA + reachB - distance);
    if (penetration <= 0) return 0;
  }
  return penetration;
}

/**
 * Swept-corridor clearance for a proposed junction movement: the
 * centre path from stop line through the connector to the exit
 * clear point, widened by the vehicle footprint, must not touch
 * any obstacle footprint. Granting a reservation only when this
 * holds (plus room to stop behind an exit queue, which the caller
 * encodes in the path end) keeps a stopped queue tail or a car
 * standing in the box from being driven into.
 */
export function junctionPathClear(points: readonly LanePoint[],
    halfWidth: number, halfLength: number,
    obstacles: readonly LaneObstacle[], margin = .25,
    y?: number, halfHeight?: number): boolean {
  if (!points.length) return true;
  const segments = points.length === 1 ? [[points[0]!, points[0]!]] as const
    : points.slice(1).map((point, i) => [points[i]!, point] as const);
  for (const [from, to] of segments) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    const yaw = length > 1e-6 ? Math.atan2(dx, dz) : 0;
    const corridor: OrientedBox = {
      x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, yaw,
      halfWidth, halfLength: length / 2 + halfLength,
      ...(y !== undefined ? { y } : {}),
      ...(halfHeight !== undefined ? { halfHeight } : {}),
    };
    for (const obstacle of obstacles) {
      if (boxPenetration(corridor,
        { ...obstacle, yaw: obstacle.yaw ?? yaw }, margin) > 0) return false;
    }
  }
  return true;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const wrapAngle = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));

/**
 * Exact one-step braking profile: braking at the normal rate from
 * this speed lands on the same profile next step, so planned stops
 * never pulse hard.
 */
export const brakingProfile = (distance: number, dt: number) =>
  Math.sqrt((TRAFFIC_NORMAL_DECEL * dt) ** 2
    + 2 * TRAFFIC_NORMAL_DECEL * Math.max(0, distance)) - TRAFFIC_NORMAL_DECEL * dt;

/** Service vehicles and cyclists are slower in both runtimes. */
export const variantSpeedCap = (variant: number) =>
  variant === 6 ? 4 : variant >= 3 ? 7 : Infinity;

/**
 * Cruise speed from an authored road speed limit. Original lanes
 * carry no limit, so that adapter supplies its class limit (11
 * boulevard / 7 local) as data instead; the cap/slow decisions
 * below are the shared part.
 */
export const authoredCruise = (speedKmh: number) =>
  clamp(speedKmh / 3.6 * .8, 2.5, 9);

/** Shared cruise decision: road limit, variant cap, slow-zone cap. */
export const cruiseSpeed = (limit: number, variant: number, slow: boolean) =>
  Math.min(limit, variantSpeedCap(variant), slow ? 4.5 : Infinity);

/**
 * Front clearance kept to an obstacle's rear at standstill. The
 * 3.5 m centre clearance is the original value; long vehicles keep
 * at least .75 m of bumper gap instead of overlapping the obstacle.
 */
export const frontClearanceFor = (halfLength: number) =>
  Math.max(3.5, halfLength + .75);

/** Oriented footprint frame of an obstacle relative to a driver. */
export function obstacleFrame(pose: LanePoint & { readonly y?: number },
    dir: LaneDirection,
    halfWidth: number, obstacle: LaneObstacle, halfHeight?: number) {
  const x = obstacle.x - pose.x, z = obstacle.z - pose.z;
  const longitudinal = x * dir.dx + z * dir.dz;
  const lateral = x * dir.dz - z * dir.dx;
  const rel = obstacle.yaw === undefined ? 0
    : Math.abs(Math.sin(obstacle.yaw - Math.atan2(dir.dx, dir.dz)));
  const along = Math.sqrt(1 - rel * rel);
  const fwdExtent = obstacle.halfLength * along + obstacle.halfWidth * rel;
  const latExtent = obstacle.halfWidth * along + obstacle.halfLength * rel;
  return {
    longitudinal, lateral, fwdExtent, latExtent,
    inCorridor: !heightSeparated(pose.y, halfHeight, obstacle)
      && Math.abs(lateral) < halfWidth + latExtent + .3,
  };
}

export type FrontBlocker = { obstacle: LaneObstacle; gap: number };
/**
 * Centre-to-obstacle-rear distance along the actual path ahead, or
 * undefined when the obstacle footprint never touches the swept
 * corridor. Heading projection alone frames an oncoming queue
 * beside a turning connector as a front blocker and strands the
 * reservation owner in the box; the path corridor does not.
 */
export function obstaclePathGap(points: readonly LanePoint[],
    halfWidth: number, obstacle: LaneObstacle,
    y?: number, halfHeight?: number): number | undefined {
  if (heightSeparated(y, halfHeight, obstacle)) return undefined;
  let travelled = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1]!, to = points[i]!;
    const dx = to.x - from.x, dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    if (travelled > TRAFFIC_DETECTION_DISTANCE) return undefined;
    const yaw = Math.atan2(dx, dz);
    const corridor: OrientedBox = {
      x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, yaw,
      halfWidth, halfLength: length / 2,
      ...(y !== undefined ? { y } : {}),
      ...(halfHeight !== undefined ? { halfHeight } : {}),
    };
    if (boxPenetration(corridor,
        { ...obstacle, yaw: obstacle.yaw ?? yaw }, .15) > 0) {
      const ux = dx / length, uz = dz / length;
      const projection = (obstacle.x - from.x) * ux
        + (obstacle.z - from.z) * uz;
      const rel = obstacle.yaw === undefined ? 0
        : Math.abs(Math.sin(obstacle.yaw - yaw));
      const extent = obstacle.halfLength * Math.sqrt(1 - rel * rel)
        + obstacle.halfWidth * rel;
      const centre = travelled + projection;
      // Detection distance is centre-based, as before: a long
      // obstacle whose centre is beyond it is not yet seen.
      return centre > TRAFFIC_DETECTION_DISTANCE
        ? undefined : centre - extent;
    }
    travelled += length;
  }
  return undefined;
}
/**
 * The nearest obstacle in the corridor ahead, if any. Queued cars
 * see the car in front of them, never the player farther ahead, so
 * only the front car honks or plans a bypass. `gap` is centre to
 * obstacle rear, matching the original honk threshold.
 */
export function frontBlocker(pose: LanePoint & { readonly y?: number },
    dir: LaneDirection,
    halfWidth: number, obstacles: readonly LaneObstacle[],
    halfHeight?: number,
    pathAhead?: readonly LanePoint[]): FrontBlocker | undefined {
  let nearest: FrontBlocker | undefined;
  for (const obstacle of obstacles) {
    const gap = pathAhead && pathAhead.length > 1
      ? obstaclePathGap(pathAhead, halfWidth, obstacle, pose.y, halfHeight)
      : (() => {
          const frame = obstacleFrame(pose, dir, halfWidth, obstacle,
            halfHeight);
          return frame.inCorridor && frame.longitudinal >= 0
            ? frame.longitudinal - frame.fwdExtent : undefined;
        })();
    if (gap === undefined || gap > 14) continue;
    if (!nearest || gap < nearest.gap) nearest = { obstacle, gap };
  }
  return nearest;
}

/** A front blocker worth passing: the player, or a small pedestrian. */
export const passableBlocker = (front: FrontBlocker | undefined) =>
  front && front.gap < 4.7 && (front.obstacle.honk || front.obstacle.small)
    ? front.obstacle : undefined;

/**
 * Honk only when this car wants to drive (no junction/signal/taxi
 * stop near), is effectively standing, and the player blocks its
 * lane. Queued cars behind traffic, props or police stay silent.
 */
export function honkDecision(input: {
  front: FrontBlocker | undefined; speed: number;
  stopDistance: number; remaining: number; maneuver: boolean;
}): boolean {
  return !input.maneuver && input.stopDistance > 8 && input.remaining > 6
    && input.speed < .6 && !!input.front?.obstacle.honk && input.front.gap < 4.7;
}

/** Finite accel/decel clamp: hard rate only for a late obstacle. */
export function clampSpeedChange(target: number, actual: number, dt: number) {
  const decel = actual - target > TRAFFIC_NORMAL_DECEL * dt + .02
    ? TRAFFIC_HARD_DECEL : TRAFFIC_NORMAL_DECEL;
  return clamp(target, Math.max(0, actual - decel * dt), actual + 3 * dt);
}

export type SpeedDecision = {
  /** Desired speed before the accel/decel clamp. */
  target: number;
  /** Commanded speed after the clamp; adapters integrate this. */
  speed: number;
  /** Distance to the nearest planned stop (gate/yield/taxi/bus/end). */
  stopDistance: number;
  front: FrontBlocker | undefined;
};

/**
 * The one speed decision for both runtimes: cruise capped by the
 * braking profile to every planned stop (signal gate, junction
 * reservation/yield, taxi/bus stop, lane end — adapters supply the
 * stop positions as data) and by the gap profile to every obstacle
 * in the corridor.
 */
export function decideSpeed(input: {
  pose: LanePoint & { readonly y?: number }; dir: LaneDirection;
  halfWidth: number; halfLength: number; halfHeight?: number;
  cruise: number; progress: number;
  stops: readonly number[];
  obstacles: readonly LaneObstacle[];
  actualSpeed: number; dt: number;
  frontClearance?: number;
  /** Actual centre path ahead (lane, connector, exit lane) as
   * adapter geometry; obstacle relevance is swept-corridor based. */
  pathAhead?: readonly LanePoint[];
}): SpeedDecision {
  const stopDistance = Math.min(Infinity,
    ...input.stops.map(stop => stop - input.progress));
  let target = Math.min(input.cruise, brakingProfile(stopDistance, input.dt));
  const clearance = input.frontClearance ?? frontClearanceFor(input.halfLength);
  for (const obstacle of input.obstacles) {
    const gap = input.pathAhead && input.pathAhead.length > 1
      ? obstaclePathGap(input.pathAhead, input.halfWidth, obstacle,
          input.pose.y, input.halfHeight)
      : (() => {
          const frame = obstacleFrame(input.pose, input.dir,
            input.halfWidth, obstacle, input.halfHeight);
          return frame.inCorridor
              && frame.longitudinal >= -input.halfLength
              && frame.longitudinal <= TRAFFIC_DETECTION_DISTANCE
            ? frame.longitudinal - frame.fwdExtent : undefined;
        })();
    if (gap === undefined) continue;
    target = Math.min(target, brakingProfile(gap - clearance, input.dt));
  }
  return {
    target,
    speed: clampSpeedChange(target, input.actualSpeed, input.dt),
    stopDistance,
    front: frontBlocker(input.pose, input.dir, input.halfWidth,
      input.obstacles, input.halfHeight, input.pathAhead),
  };
}

/** Steering toward a lookahead point at the commanded speed. */
export function steerCommand(input: {
  pose: LanePoint; yaw: number; target: LanePoint; speed: number;
}) {
  const dx = input.target.x - input.pose.x, dz = input.target.z - input.pose.z;
  const length = Math.hypot(dx, dz);
  if (length < .05) return { vx: 0, vz: 0, yawRate: 0 };
  const ux = dx / length, uz = dz / length;
  const angle = wrapAngle(Math.atan2(ux, uz) - input.yaw);
  return {
    vx: ux * input.speed, vz: uz * input.speed,
    yawRate: clamp(angle * 4, -1.7, 1.7),
  };
}

/**
 * Closed-loop progress: only the body's actual movement advances
 * the lane cursor, with gentle drift correction. Kinematic adapters
 * integrate their cursor directly and do not need this.
 */
export function projectProgress(
    sample: (progress: number) => LanePoint & LaneDirection,
    progress: number, before: LanePoint, after: LanePoint, length: number) {
  const tangent = sample(progress);
  const step = (after.x - before.x) * tangent.dx + (after.z - before.z) * tangent.dz;
  const projected = clamp(progress + step, 0, length);
  const next = sample(projected);
  return clamp(projected
    + clamp((after.x - next.x) * next.dx + (after.z - next.z) * next.dz, -.035, .035),
    0, length);
}

/** Head-of-line check: nothing between this car and its junction gate. */
export function corridorClearAhead(
    pose: LanePoint & { readonly y?: number }, dir: LaneDirection,
    halfWidth: number, obstacles: readonly LaneObstacle[], maxAhead: number,
    halfHeight?: number) {
  return obstacles.every(obstacle => {
    const frame = obstacleFrame(pose, dir, halfWidth, obstacle, halfHeight);
    return !frame.inCorridor || frame.longitudinal <= 0
      || frame.longitudinal > maxAhead;
  });
}

/**
 * Kinematic lane advance across segment boundaries (lane -> turn ->
 * next lane). The adapter's `onBoundary` picks the next segment
 * (legal connection choice) and returns its remaining length, or
 * null to stop at the boundary (dead end, ungranted junction).
 */
export function advanceTravel(travel: number, remaining: number,
    onBoundary: () => number | null):
    { travel: number; remaining: number; stopped: boolean } {
  let left = travel, room = remaining;
  for (let guard = 0; guard < 8 && left >= room; guard++) {
    left -= room;
    const next = onBoundary();
    if (next === null) return { travel: 0, remaining: 0, stopped: true };
    room = next;
  }
  return { travel: left, remaining: room - left, stopped: false };
}

/** Per-car bypass/recovery timing state, owned by the adapter. */
export type ManeuverBrain = {
  blocked: number; displaced: number; retry: number; attempt: number;
  bypasses: number; recoveries: number; stalled: number;
  forceRecovery?: boolean; failed?: { lane: string; at: number };
};
export const createManeuverBrain = (): ManeuverBrain => ({
  blocked: 0, displaced: 0, retry: 0, attempt: 0,
  bypasses: 0, recoveries: 0, stalled: 0,
});
/** Fleet-wide planning budget: at most one maneuver plan per tick window. */
export type ManeuverBudget = { cooldown: number };
export const createManeuverBudget = (): ManeuverBudget => ({ cooldown: 0 });

/**
 * Bypass/recovery decision timing, identical in both runtimes: wait
 * BYPASS_WAIT behind a passable front blocker (honking meanwhile),
 * then ask the adapter hook to plan through its validated corridor;
 * a displaced physics body instead plans a rejoin. The adapter
 * executes the returned plan with its own body type.
 */
export function maneuverBrainStep<P>(brain: ManeuverBrain, input: {
  dt: number; speed: number; eligible: boolean; reserved: boolean;
  displaced: boolean; nearJunction: boolean; stopDistance: number;
  blocker: LaneObstacle | undefined; budget: ManeuverBudget;
}, hooks: {
  planBypass: (blocker: LaneObstacle, attempt: number) => P | undefined;
  planRecover?: (attempt: number) => P | undefined;
}): { kind: 'bypass' | 'recover'; plan: P } | undefined {
  if (!input.eligible) return undefined;
  if (input.reserved) { brain.blocked = 0; brain.displaced = 0; return undefined; }
  const blocker = !input.displaced && input.stopDistance > 8 && input.speed < .6
    ? input.blocker : undefined;
  brain.retry = Math.max(0, brain.retry - input.dt);
  brain.displaced = input.displaced && input.speed < 2
    ? brain.displaced + input.dt : 0;
  brain.blocked = blocker ? brain.blocked + input.dt : 0;
  if (brain.retry > 0 || input.budget.cooldown > 0) return undefined;
  if (brain.displaced > .4 && hooks.planRecover && !input.nearJunction) {
    brain.retry = MANEUVER_RETRY; input.budget.cooldown = .15;
    const plan = hooks.planRecover(brain.attempt);
    if (plan !== undefined) {
      brain.recoveries++; brain.displaced = 0; brain.stalled = 0;
      return { kind: 'recover', plan };
    }
    return undefined;
  }
  if (brain.blocked >= BYPASS_WAIT && blocker && !input.nearJunction) {
    brain.retry = MANEUVER_RETRY; input.budget.cooldown = .15;
    const plan = hooks.planBypass(blocker, brain.attempt++);
    if (plan !== undefined) {
      brain.bypasses++; brain.blocked = 0; brain.stalled = 0; brain.attempt = 0;
      return { kind: 'bypass', plan };
    }
  }
  return undefined;
}

/**
 * Bounded, slow maneuver driving along a planned path: speed cap,
 * end-of-segment profile, no sideways strafing while turning, and
 * the adapter's clearance hook checked at the near-future pose.
 * Physics adapters apply the velocity; kinematic adapters integrate
 * the cursor by `speed` and take the pose from the path.
 */
export function maneuverCommand(input: {
  pose: LanePoint; yaw: number;
  velocity: { vx: number; vz: number }; dt: number;
  reverse: boolean; segmentRemaining: number;
  target: LanePoint; pathPoint: LanePoint; pathYaw: number;
  clear: (point: LanePoint, yaw: number) => boolean;
}) {
  const dx = input.target.x - input.pose.x, dz = input.target.z - input.pose.z;
  const gap = Math.hypot(dx, dz);
  const direction = gap > .03 ? Math.atan2(dx, dz)
    : input.pathYaw + (input.reverse ? Math.PI : 0);
  const goalYaw = direction + (input.reverse ? Math.PI : 0);
  const angle = wrapAngle(goalYaw - input.yaw);
  const yawRate = clamp(angle * 4, -1.7, 1.7);
  const remaining = Math.max(0, input.segmentRemaining - .13);
  let speed = Math.min(input.reverse ? 1.3 : 2.6,
    Math.sqrt(2 * TRAFFIC_NORMAL_DECEL * remaining));
  if (Math.abs(angle) > .38
    || Math.hypot(input.pose.x - input.pathPoint.x,
      input.pose.z - input.pathPoint.z) > REJOIN_DISTANCE) speed = 0;
  const nextYaw = input.yaw + yawRate * input.dt;
  const projected = {
    x: input.pose.x + Math.sin(direction) * Math.max(.15, speed * input.dt),
    z: input.pose.z + Math.cos(direction) * Math.max(.15, speed * input.dt),
  };
  const safeTurn = input.clear(input.pose, nextYaw);
  const safeMove = input.clear(projected, nextYaw)
    && input.clear(input.target, input.pathYaw);
  if (!safeMove || !safeTurn) speed = 0;
  const actual = Math.hypot(input.velocity.vx, input.velocity.vz);
  const scaled = clamp(speed,
    Math.max(0, actual - TRAFFIC_HARD_DECEL * input.dt), actual + 2 * input.dt);
  return {
    vx: Math.sin(direction) * scaled, vz: Math.cos(direction) * scaled,
    yawRate: safeTurn ? yawRate : 0, speed: scaled,
  };
}
