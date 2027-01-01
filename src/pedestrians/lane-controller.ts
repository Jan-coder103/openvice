import {
  RESIDENT_CAP, RESIDENT_DOWN_SECONDS, RESIDENT_FALL_SECONDS,
  RESIDENT_GET_UP_SECONDS, phoneRaiseAt,
} from './index.ts';
import type {
  ResidentBody, ResidentPose, ResidentThreats, ResidentVisual,
} from './index.ts';
import type { Bounds, Point } from '../world/island.ts';
import type { WorldLane } from '../world/world-source.ts';

/**
 * F148 shared pedestrian controller (D-203 hard gate). One lane-walking
 * implementation over the WorldSource foot-lane contract: junction
 * turns and crossings follow the adapter's declared `next` topology,
 * foot height follows the adapter's support query (terrain, bridge
 * deck, sidewalk), and reactions (avoid, flee, witness, knockdown)
 * share the original resident timings. The original world keeps its
 * authored sidewalk strips and routines in `createResidents`; both
 * runtimes share this controller's density policy and reaction
 * timings, and city play runs the full lane walker. No original
 * coordinate is consulted here.
 */

type Lane = {
  id: string; points: readonly Point[]; at: number[]; total: number;
  next: readonly string[];
};
type Actor = {
  id: string; lane: Lane; s: number; direction: 1 | -1;
  position: ResidentPose; previous: ResidentPose; phase: number;
  visual: ResidentVisual; body?: ResidentBody;
  turn?: { to: Lane; from: Point; s: number; total: number } | undefined;
  pauseUntil: number;
  recovering?: { since: number; away: Point };
  fleeing?: { until: number; away: Point; run: boolean };
  cooldown: number; phoneSince?: number; scoldSince?: number; serial: number;
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const inside = (p: Point, b: Bounds, margin: number) =>
  p.x >= b.min.x - margin && p.x <= b.max.x + margin
  && p.z >= b.min.z - margin && p.z <= b.max.z + margin;
const normalized = (dx: number, dz: number): Point => {
  const n = Math.hypot(dx, dz);
  return n > .001 ? { x: dx / n, z: dz / n } : { x: 0, z: 1 };
};

function poseOn(lane: Lane, s: number, direction: 1 | -1): Point & { yaw: number } {
  const clamped = Math.max(0, Math.min(lane.total, s));
  let i = 1;
  while (i < lane.at.length - 1 && lane.at[i]! < clamped) i++;
  const a = lane.points[i - 1]!, b = lane.points[i]!;
  const span = Math.max(1e-6, lane.at[i]! - lane.at[i - 1]!);
  const t = (clamped - lane.at[i - 1]!) / span;
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
    yaw: Math.atan2(direction * (b.x - a.x), direction * (b.z - a.z)),
  };
}

export type PedestrianControllerOptions = {
  readonly lanes: readonly WorldLane[];
  /** Support height at the actor's level, null in/on water. */
  readonly supportY: (point: Point, actorY?: number) => number | null;
  readonly attach: (id: string) => ResidentVisual;
  readonly body?: (position: Point) => ResidentBody | null;
  readonly random?: () => number;
};

export function createPedestrianController(options: PedestrianControllerOptions) {
  const random = options.random ?? Math.random;
  const lanes = new Map<string, Lane>();
  for (const lane of options.lanes) {
    if (lane.points.length < 2) continue;
    const at = [0];
    for (let i = 1; i < lane.points.length; i++)
      at.push(at[i - 1]! + distance(lane.points[i]!, lane.points[i - 1]!));
    if (at.at(-1)! < 6) continue;
    lanes.set(lane.id, { id: lane.id, points: lane.points, at, total: at.at(-1)!, next: lane.next });
  }
  // Spatial spawn-candidate index: spawn windows scan only cells
  // near the player, never every foot lane in the document.
  const spawnIndex = new Map<string, { lane: Lane; s: number; x: number; z: number }[]>();
  for (const lane of lanes.values()) {
    for (let s = 3; s < lane.total - 3; s += 7) {
      const pose = poseOn(lane, s, 1);
      const key = Math.floor(pose.x / 32) + ':' + Math.floor(pose.z / 32);
      const list = spawnIndex.get(key) ?? [];
      list.push({ lane, s, x: pose.x, z: pose.z });
      spawnIndex.set(key, list);
    }
  }
  const actors = new Map<string, Actor>();
  let serial = 0, removed = 0, seconds = 0, nextSpawn = 0;
  let nextScold = 0, nextCrashWitness = 0;

  function release(actor: Actor) {
    actors.delete(actor.id);
    try { actor.body?.dispose(); } finally { actor.visual.dispose(); }
    removed++;
  }
  function footY(point: Point, actorY?: number): number | null {
    return options.supportY(point, actorY);
  }
  function spawn(lane: Lane, s: number, direction: 1 | -1): Actor | null {
    const pose = poseOn(lane, s, direction);
    const y = footY(pose);
    if (y === null) return null;
    const body = options.body?.(pose);
    if (options.body && !body) return null;
    const id = 'pedestrian:' + (serial + 1);
    try {
      const visual = options.attach(id);
      const position: ResidentPose = {
        ...pose, motion: 'idle', seconds: (serial * 3.71) % 19, footY: y,
      };
      const actor: Actor = {
        id, lane, s, direction, position, previous: position,
        phase: position.seconds, visual, pauseUntil: 0, cooldown: 0, serial,
        ...(body ? { body } : {}),
      };
      try { visual.move(position); } catch (error) { visual.dispose(); throw error; }
      serial++;
      actors.set(id, actor);
      return actor;
    } catch (error) { body?.dispose(); throw error; }
  }
  function reaction(actor: Actor, away: Point) {
    delete actor.phoneSince; delete actor.scoldSince;
    actor.recovering = { since: seconds, away };
    delete actor.fleeing;
    actor.position = {
      ...actor.position, yaw: Math.atan2(-away.x, -away.z), motion: 'idle',
      reaction: { stage: 'fall', progress: 0 },
    };
  }
  function flee(actor: Actor, away: Point, run: boolean) {
    delete actor.phoneSince;
    actor.fleeing = { away, run, until: seconds + (run ? 2.6 : 1.4) };
    actor.cooldown = seconds + (run ? 3 : 1.8);
  }
  function sweptClear(actor: Actor, next: Point,
      hazards: readonly (Point & { radius: number })[],
      ready: (p: Point) => boolean): number | null {
    // Sample the whole step, not only its end: no hidden progress and
    // no jumping a blocker, unloaded seam or water edge in one step.
    const span = distance(actor.position, next);
    const samples = Math.max(1, Math.ceil(span / .22));
    let y: number | null = null;
    for (let i = 1; i <= samples; i++) {
      const at = {
        x: actor.position.x + (next.x - actor.position.x) * i / samples,
        z: actor.position.z + (next.z - actor.position.z) * i / samples,
      };
      y = footY(at, actor.position.footY);
      if (y === null || !ready(at)) return null;
      if (Math.abs(y - (actor.position.footY ?? y)) > .65) return null;
      if (hazards.some(hazard => distance(at, hazard) < hazard.radius + .48))
        return null;
      if ([...actors.values()].some(other => other !== actor
        && distance(at, other.position) < 1.0)) return null;
    }
    return y;
  }
  function moveFree(actor: Actor, target: Point, ready: (p: Point) => boolean,
      speed: number, dt: number,
      hazards: readonly (Point & { radius: number })[] = []): boolean {
    const step = Math.min(speed * dt, distance(actor.position, target));
    const direction = normalized(target.x - actor.position.x, target.z - actor.position.z);
    const next = {
      x: actor.position.x + step * direction.x,
      z: actor.position.z + step * direction.z,
    };
    const y = step < .001 ? null : sweptClear(actor, next, hazards, ready);
    if (y === null || actor.body?.clear(next) === false) return false;
    actor.position = {
      ...next, yaw: Math.atan2(direction.x, direction.z),
      motion: speed > 2 ? 'run' : 'walk', seconds: seconds + actor.phase, footY: y,
    };
    return true;
  }
  function chooseNext(actor: Actor): Lane | null {
    const candidates = actor.lane.next
      .map(id => lanes.get(id)).filter((lane): lane is Lane => !!lane);
    if (!candidates.length) return null;
    // Prefer continuing roughly straight; crossings and turns stay
    // possible, U-turns onto the opposite sidewalk included.
    const heading = {
      x: Math.sin(actor.position.yaw), z: Math.cos(actor.position.yaw),
    };
    const scored = candidates.map(lane => {
      const pose = poseOn(lane, Math.min(4, lane.total), 1);
      const start = lane.points[0]!;
      const dir = normalized(pose.x - start.x, pose.z - start.z);
      return { lane, score: dir.x * heading.x + dir.z * heading.z + random() * .9 };
    }).sort((a, b) => b.score - a.score);
    return scored[0]!.lane;
  }
  function advance(actor: Actor, dt: number,
      hazards: readonly (Point & { radius: number })[],
      ready: (p: Point) => boolean, threats: ResidentThreats) {
    const idle = () => {
      const { reaction: _reaction, ...pose } = actor.position;
      actor.position = { ...pose, motion: 'idle', seconds: seconds + actor.phase };
    };
    if (actor.recovering) {
      const elapsed = Math.max(0, seconds - actor.recovering.since);
      const key = (stage: 'fall' | 'get-up', progress: number) => {
        actor.position = {
          ...actor.position, motion: 'idle', seconds: seconds + actor.phase,
          reaction: { stage, progress },
        };
      };
      if (elapsed < RESIDENT_FALL_SECONDS + RESIDENT_DOWN_SECONDS) {
        key('fall', Math.min(1, elapsed / RESIDENT_FALL_SECONDS)); return;
      }
      const up = (elapsed - RESIDENT_FALL_SECONDS - RESIDENT_DOWN_SECONDS)
        / RESIDENT_GET_UP_SECONDS;
      if (up < 1) { key('get-up', Math.min(.85, up)); return; }
      const { away } = actor.recovering;
      delete actor.recovering;
      idle();
      flee(actor, away, true);
    }
    if (!actor.fleeing && seconds >= actor.cooldown) {
      const { walker } = threats;
      if (walker && actor.body?.touchesPlayer()
        && (actor.position.x - walker.x) * walker.dx
          + (actor.position.z - walker.z) * walker.dz > .015) {
        const away = normalized(actor.position.x - walker.x, actor.position.z - walker.z);
        if (walker.sprint) { reaction(actor, away); return; }
        flee(actor, away, false);
      } else {
        const car = threats.vehicles?.find(vehicle => {
          const speed = Math.hypot(vehicle.vx, vehicle.vz);
          if (speed < 1.5) return false;
          const dx = vehicle.vx / speed, dz = vehicle.vz / speed;
          const x = actor.position.x - vehicle.x, z = actor.position.z - vehicle.z;
          const forward = x * dx + z * dz;
          return forward > .15
            && forward < vehicle.halfLength + Math.min(7, speed * 1.05)
            && Math.abs(x * dz - z * dx) < vehicle.halfWidth + .55;
        });
        if (car) {
          const cross = (actor.position.x - car.x) * car.vz
            - (actor.position.z - car.z) * car.vx;
          const sign = cross >= 0 ? 1 : -1;
          flee(actor, normalized(sign * car.vz, -sign * car.vx), true);
          if (car.player && seconds >= nextScold) {
            nextScold = seconds + 3;
            actor.scoldSince = seconds;
          }
        }
      }
    }
    if (actor.phoneSince !== undefined) {
      if (seconds - actor.phoneSince < 3.6 && !actor.fleeing) { idle(); return; }
      delete actor.phoneSince;
    }
    if (actor.fleeing && seconds < actor.fleeing.until) {
      const { away, run } = actor.fleeing;
      const moved = [0, .7, -.7, 1.35, -1.35].some(angle => {
        const x = away.x * Math.cos(angle) - away.z * Math.sin(angle);
        const z = away.z * Math.cos(angle) + away.x * Math.sin(angle);
        return moveFree(actor, { x: actor.position.x + x, z: actor.position.z + z },
          ready, run ? 3.5 : 1.55, dt, hazards);
      });
      if (!moved) idle();
      return;
    }
    delete actor.fleeing;
    // Return to the lane after fleeing off it.
    const home = poseOn(actor.lane, actor.s, actor.direction);
    if (distance(home, actor.position) > .35 && !actor.turn) {
      if (!moveFree(actor, home, ready, 1.25, dt, hazards)) idle();
      return;
    }
    if (seconds < actor.pauseUntil) { idle(); return; }
    const jog = (seconds + actor.phase) % 19 >= 14 && (seconds + actor.phase) % 19 < 17
      && actor.serial % 3 === 0;
    const speed = jog ? 2.45 : 1.28;
    // Proposed lane/turn/s/pose live in scratch until the swept step
    // validates; blocked actors wait with zero hidden progress, so a
    // later clear sample can never teleport them across a blocker.
    const scratch = {
      lane: actor.lane, s: actor.s, direction: actor.direction,
      turn: actor.turn ? { ...actor.turn } : undefined,
      pauseUntil: actor.pauseUntil,
    };
    let travel = speed * dt;
    for (let guard = 0; guard < 4 && travel > 0; guard++) {
      if (scratch.turn) {
        const left = scratch.turn.total - scratch.turn.s;
        if (travel < left) { scratch.turn.s += travel; travel = 0; break; }
        travel -= left;
        scratch.lane = scratch.turn.to;
        scratch.s = 0;
        scratch.direction = 1;
        scratch.turn = undefined;
        continue;
      }
      const remaining = scratch.direction === 1
        ? scratch.lane.total - scratch.s : scratch.s;
      if (travel < remaining) {
        scratch.s += scratch.direction * travel;
        travel = 0;
        break;
      }
      travel -= remaining;
      scratch.s = scratch.direction === 1 ? scratch.lane.total : 0;
      const next = scratch.direction === 1 ? chooseNext(actor) : null;
      if (!next) {
        // Dead end: pause, turn around, walk back. Never invent a turn.
        scratch.direction = scratch.direction === 1 ? -1 : 1;
        scratch.pauseUntil = seconds + .8;
        break;
      }
      const from = poseOn(scratch.lane, scratch.s, 1);
      const to = next.points[0]!;
      const total = distance(from, to);
      if (total < .05) {
        scratch.lane = next; scratch.s = 0; scratch.direction = 1;
        continue;
      }
      // Junction connector: the declared next-lane link, swept-checked
      // below like every other step (support, readiness, hazards).
      scratch.turn = { to: next, from: { x: from.x, z: from.z }, s: 0, total };
    }
    let pose: Point & { yaw: number };
    if (scratch.turn) {
      const to = scratch.turn.to.points[0]!;
      const t = Math.min(1, scratch.turn.s / scratch.turn.total);
      pose = {
        x: scratch.turn.from.x + (to.x - scratch.turn.from.x) * t,
        z: scratch.turn.from.z + (to.z - scratch.turn.from.z) * t,
        yaw: Math.atan2(to.x - scratch.turn.from.x, to.z - scratch.turn.from.z),
      };
    } else pose = poseOn(scratch.lane, scratch.s, scratch.direction);
    // A lane-end pause/turn-around proposes no movement; commit it.
    const still = distance(pose, actor.position) < .001;
    const y = still ? actor.position.footY ?? footY(pose, actor.position.footY)
      : sweptClear(actor, pose, hazards, ready);
    if (y === null || y === undefined
      || (!still && actor.body?.clear(pose) === false)) {
      idle();
      return;
    }
    actor.lane = scratch.lane; actor.s = scratch.s;
    actor.direction = scratch.direction; actor.turn = scratch.turn;
    actor.pauseUntil = scratch.pauseUntil;
    actor.position = {
      ...pose, motion: still ? 'idle' : jog ? 'run' : 'walk',
      seconds: seconds + actor.phase, footY: y,
    };
  }

  return {
    /**
     * Spawn/despawn around the player. `target` is the density-policy
     * count for the current phase/rain/zone; excess actors only leave
     * off-screen, never in view.
     */
    update(player: Point, view: Bounds, target: number,
        hazards: readonly (Point & { radius: number })[],
        ready: (p: Point) => boolean) {
      for (const actor of actors.values())
        if ([actor.position, actor.previous].every(p =>
          distance(player, p) > 87 && !inside(p, view, 10))) release(actor);
      if (actors.size > target) {
        for (const actor of actors.values()) {
          if (actors.size <= target) break;
          if (distance(player, actor.position) > 40
            && !inside(actor.position, view, 2)) release(actor);
        }
      }
      if (actors.size >= Math.min(RESIDENT_CAP, target) || seconds < nextSpawn) return;
      nextSpawn = seconds + .32;
      const eligible: { lane: Lane; s: number; rank: number }[] = [];
      const reach = Math.ceil(65 / 32);
      const cx = Math.floor(player.x / 32), cz = Math.floor(player.z / 32);
      for (let ix = cx - reach; ix <= cx + reach; ix++)
        for (let iz = cz - reach; iz <= cz + reach; iz++)
          for (const candidate of spawnIndex.get(ix + ':' + iz) ?? []) {
            const { lane, s } = candidate;
            const pose = candidate;
            const d = distance(player, pose);
            if (d > 65 || d < 13 || inside(pose, view, 2) || !ready(pose)) continue;
            if (hazards.some(hazard => distance(pose, hazard) < hazard.radius + .48)) continue;
            if ([...actors.values()].some(actor => distance(actor.position, pose) < 8)) continue;
            if (footY(pose) === null) continue;
            eligible.push({ lane, s, rank: d + random() * 18 });
          }
      eligible.sort((a, b) => a.rank - b.rank);
      const choice = eligible[0];
      if (choice) spawn(choice.lane, choice.s, 1);
    },
    step(dt: number, hazards: readonly (Point & { radius: number })[],
        ready: (point: Point) => boolean, threats: ResidentThreats = {}) {
      seconds += dt;
      for (const actor of actors.values()) {
        actor.previous = actor.position;
        advance(actor, dt, hazards, ready, threats);
        actor.body?.move(actor.position);
      }
    },
    roadKnockdown(bodies: readonly Readonly<{ id: number }>[], source: Point) {
      let struck = false;
      for (const actor of actors.values()) {
        if (actor.recovering || !actor.body?.token
          || !bodies.includes(actor.body.token)) continue;
        reaction(actor, normalized(actor.position.x - source.x, actor.position.z - source.z));
        actor.previous = actor.position;
        struck = true;
      }
      return struck;
    },
    reportCrash(source: Point, struck: readonly Readonly<{ id: number }>[] = []) {
      if (seconds < nextCrashWitness) return false;
      let nearest: Actor | undefined, nearestDistance = 12;
      for (const actor of actors.values()) {
        if (actor.recovering || actor.fleeing || actor.phoneSince !== undefined
          || (actor.body?.token && struck.includes(actor.body.token))) continue;
        const d = distance(actor.position, source);
        if (d > nearestDistance) continue;
        nearestDistance = d; nearest = actor;
      }
      if (!nearest) return false;
      nextCrashWitness = seconds + 9;
      nearest.phoneSince = seconds;
      nearest.position = {
        ...nearest.position,
        yaw: Math.atan2(source.x - nearest.position.x, source.z - nearest.position.z),
        motion: 'idle',
      };
      return true;
    },
    witnesses() {
      return [...actors.values()].flatMap(actor =>
        !actor.recovering && actor.body?.token
          ? [{ point: { x: actor.position.x, y: (actor.position.footY ?? 0) + 1.32, z: actor.position.z }, body: actor.body.token }]
          : []);
    },
    render(alpha: number) {
      for (const actor of actors.values()) {
        const p = actor.previous, q = actor.position;
        const reactionPose = p.reaction?.stage === q.reaction?.stage && p.reaction && q.reaction
          ? { ...q.reaction, progress: p.reaction.progress + (q.reaction.progress - p.reaction.progress) * alpha }
          : q.reaction;
        actor.visual.move({
          ...q,
          x: p.x + (q.x - p.x) * alpha,
          z: p.z + (q.z - p.z) * alpha,
          footY: (p.footY ?? q.footY ?? 0) + ((q.footY ?? 0) - (p.footY ?? 0)) * alpha,
          seconds: p.seconds + (q.seconds - p.seconds) * alpha,
          ...(actor.scoldSince !== undefined && seconds - actor.scoldSince < 1.7
            ? { scold: true } : {}),
          ...(actor.phoneSince !== undefined
            ? { phoneRaise: phoneRaiseAt(seconds - actor.phoneSince) } : {}),
          ...(reactionPose ? { reaction: reactionPose } : {}),
        });
      }
    },
    appendTrackSources(out: { id: string; x: number; z: number; yaw: number; motion: string }[]) {
      for (const actor of actors.values()) out.push({
        id: `npc:${actor.id}`, x: actor.position.x, z: actor.position.z,
        yaw: actor.position.yaw, motion: actor.position.motion,
      });
    },
    snapshot() {
      return {
        cap: RESIDENT_CAP, spawned: serial, despawned: removed,
        live: [...actors.values()].map(actor => ({
          id: actor.id, lane: actor.lane.id, solid: actor.body !== undefined,
          ...actor.position,
        })),
      };
    },
    dispose() { for (const actor of actors.values()) release(actor); },
  };
}
export type PedestrianController = ReturnType<typeof createPedestrianController>;
