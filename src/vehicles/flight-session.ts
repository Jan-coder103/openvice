import type { PhysicsPose } from '../core/index';
import type { PhysicsSimulation, PhysicsBody } from '../physics/index';
import type { MainScene } from '../rendering/index';
import type { SceneryModel } from '../world/scenery';
import { ISLAND_BOUNDS } from '../world/island.ts';
import { createVehicleInstance } from './index.ts';
import type { VehicleDefinition } from './index.ts';
import { VEHICLE_DRIVER, vehicleExitCandidates } from './interaction.ts';
import { interpolateAircraft } from './aircraft.ts';
import { stepVehicleController } from './controller.ts';
import type { VehicleControllerState } from './controller.ts';
import { helicopterLandingHeight } from '../world/helipad.ts';
import type { AircraftState, AircraftInput, FlightEnvironment } from './aircraft.ts';

export interface AirframeConfig {
  readonly id: string;
  readonly name: string;
  readonly definition: VehicleDefinition<'air'> & { readonly model: SceneryModel };
  readonly origin: AircraftState;
  readonly scale: number;
  readonly controls: string;
  readonly landingHint: string;
  /** Fixed-wing step only (issue #205). Helicopters step through the
   * shared vehicle controller, like city play. */
  step?(state: AircraftState, input: AircraftInput, dt: number,
    env: FlightEnvironment): AircraftState;
}

const footprint = (airframe: AirframeConfig) => Math.hypot(airframe.definition.size[0], airframe.definition.size[2]) / 2 + 1.4;
function halfOf(airframe: AirframeConfig) {
  const [x,y,z] = airframe.definition.size;
  return { x: x/2, y: y/2, z: z/2 };
}
const asPose = (s: AircraftState, height: number): PhysicsPose => ({
  position: { x: s.x, y: s.y + height, z: s.z },
  rotation: { x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) },
});

export function createFlightSession(physics: PhysicsSimulation, scene: MainScene, configs: readonly AirframeConfig[]) {
  type Actor = { config: AirframeConfig; body: PhysicsBody; visual: { dispose(): void };
    instance: ReturnType<typeof createVehicleInstance>; state: AircraftState; previous: AircraftState; spin: number;
    /** Shared controller for helicopters; null for the plane. */
    controller: VehicleControllerState | null };
  const actors = new Map<string, Actor>();
  let pilot: Actor | null = null;
  function release(actor: Actor): void {
    actors.delete(actor.config.id);
    actor.instance.dispose();
    try { physics.removeBody(actor.body); } finally { actor.visual.dispose(); }
  }
  const grounded = (a: Actor): boolean => a.state.grounded && Math.abs(a.state.speed) <= .55;
  const nearby = (position: PhysicsPose['position']) => {
    for (const a of actors.values()) {
      // Prefer boarding at either side of the cabin. The ray rejects intervening structures.
      const p = a.state;
      const center = { x: p.x, y: position.y, z: p.z };
      if (grounded(a) && Math.abs(p.y - position.y) < 1.5
        && Math.hypot(position.x - p.x, position.z - p.z) <= .5 * a.config.definition.size[0] + 1.75
        && physics.canReachBody(position, center, a.body)) return a;
    }
    return null;
  };
  return {
    active: () => pilot !== null,
    id: () => pilot?.config.id ?? null,
    pilotState: () => pilot ? { id: pilot.config.id, ...pilot.state } : null,
    pilotBody: () => pilot?.body,
    criticalFootprint: () => pilot ? footprint(pilot.config) : 0,
    pose(alpha = 1): PhysicsPose | null {
      return pilot ? asPose(interpolateAircraft(pilot.previous, pilot.state, alpha), 1.12) : null;
    },
    update(position: PhysicsPose['position'], view: { min: { x: number; z: number }; max: { x: number; z: number } },
      ready: (x: number, z: number, radius: number) => boolean) {
      for (const config of configs) {
        const { id, origin, definition, scale } = config;
        const distance = Math.hypot(position.x - origin.x, position.z - origin.z);
        const actor = actors.get(id);
        const radius = footprint(config);
        if (actor) {
          const s = actor.state;
          if (actor !== pilot && distance > 100 && Math.hypot(position.x - s.x, position.z - s.z) > 100
            && (s.x + radius < view.min.x || s.x - radius > view.max.x
              || s.z + radius < view.min.z || s.z - radius > view.max.z)) release(actor);
        } else if (distance < 70 && distance > config.definition.size[0] / 2 + .65 && ready(origin.x, origin.z, radius)) {
          const half = halfOf(config);
          const body = physics.createAircraftBody(asPose(origin, half.y).position, half, origin.yaw);
          try {
            const placement = { id, model: definition.model, position: [origin.x, origin.y, origin.z] as const,
              yaw: origin.yaw, scale: [scale, scale, scale] as const,
              bounds: { min: { x: origin.x - radius, z: origin.z - radius }, max: { x: origin.x + radius, z: origin.z + radius } } };
            const visual = scene.addVehicle(placement, definition.size);
            const instance = createVehicleInstance(id, definition, placement);
            const controller = instance.controller();
            if (controller) {
              controller.speed = origin.speed;
              controller.verticalSpeed = origin.verticalSpeed;
              controller.grounded = origin.grounded;
            }
            actors.set(id, { config, body, visual, state: origin, previous: origin, spin: 0,
              instance, controller });
          } catch (error) { physics.removeBody(body); throw error; }
        }
      }
    },
    board(position: PhysicsPose['position']): boolean {
      if (pilot) return false;
      const a = nearby(position);
      if (!a || !a.instance.occupy('driver', VEHICLE_DRIVER)) return false;
      pilot = a;
      return true;
    },
    tryExit(findStand: (spot: { x: number; z: number }, body: PhysicsBody) => PhysicsPose['position'] | null) {
      if (!pilot || !grounded(pilot)) return null;
      const { state: s, config, instance, body } = pilot;
      for (const spot of vehicleExitCandidates(config.definition, { position: [s.x, s.y, s.z], yaw: s.yaw }, 1)) {
        const stand = findStand(spot, body);
        if (stand && instance.vacate('driver', VEHICLE_DRIVER)) {
          pilot = null;
          return stand;
        }
      }
      return null;
    },
    hint(position: PhysicsPose['position'], canBoard: boolean, noSafeExit: boolean): string | null {
      if (pilot) return [pilot.config.controls,
        grounded(pilot) ? noSafeExit ? 'No safe place to exit' : 'E · Exit' : pilot.config.landingHint].join(' · ');
      const candidate = canBoard ? nearby(position) : null;
      return candidate ? `E · Enter ${candidate.config.name}` : null;
    },
    step(input: AircraftInput, dt: number, ready: (x: number, z: number, radius: number) => boolean) {
      if (!pilot) return;
      const a = pilot, half = halfOf(a.config), radius = footprint(a.config);
      a.previous = a.state;
      const hasReadyFootprint = (x: number, z: number) =>
        x > ISLAND_BOUNDS.min.x + radius && x < ISLAND_BOUNDS.max.x - radius
        && z > ISLAND_BOUNDS.min.z + radius && z < ISLAND_BOUNDS.max.z - radius
        && ready(x, z, radius - 1);
      const env: FlightEnvironment = {
        landingAt: (x, z, yaw) => a.state.y <= 4.25 && hasReadyFootprint(x, z)
          ? helicopterLandingHeight(x, z, yaw, physics.groundHeightAt) : null,
        canMoveTo: (x, y, z, yaw) => hasReadyFootprint(x, z)
          && physics.isAircraftClear(a.body, { x, y: y + half.y, z }, half, yaw),
      };
      if (a.controller) {
        // Shared controller helicopter step. The original helicopter
        // has no fuel/damage system (city craft do), so fuel is
        // disabled and the countdown deferred/never fed: power stays
        // 1 and this is the raw stepHelicopter sequence as before.
        const c = a.controller;
        c.x = a.state.x; c.y = a.state.y; c.z = a.state.z;
        c.yaw = a.state.yaw; c.speed = a.state.speed;
        c.verticalSpeed = a.state.verticalSpeed;
        c.grounded = a.state.grounded;
        stepVehicleController(c, {
          throttle: Math.max(0, input.throttle),
          brake: Math.max(0, -input.throttle),
          steer: input.turn, lift: input.lift,
        }, dt, { flight: env, fuelEnabled: false,
          deferDamageCountdown: true });
        a.state = { x: c.x, y: c.y, z: c.z, yaw: c.yaw, speed: c.speed,
          verticalSpeed: c.verticalSpeed, grounded: c.grounded };
      } else if (a.config.step) {
        a.state = a.config.step(a.state, input, dt, env);
      }
      physics.moveAircraft(a.body, asPose(a.state, half.y).position, a.state.yaw);
      a.spin += dt;
    },
    render(alpha: number) {
      for (const a of actors.values()) {
        const p = pilot === a ? interpolateAircraft(a.previous, a.state, alpha) : a.state;
        scene.moveVehicle(a.config.id, [p.x, p.y, p.z], p.yaw, a.spin);
      }
    },
    hitboxes(alpha: number) {
      return [...actors.values()].map(a => ({ id: a.config.id, halfExtents: halfOf(a.config), pose: physics.getPose(a.body, alpha) }));
    },
    snapshot() {
      return [...actors.values()].map(a => ({ ...a.instance.snapshot(), ...a.state }));
    },
    dispose() {
      pilot = null;
      for (const a of actors.values()) release(a);
    },
  };
}
