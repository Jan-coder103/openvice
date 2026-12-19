import type { MainScene } from '../rendering/index.ts';
import { LAND_CARS, SERVICE_VEHICLES } from '../world/parking.ts';
import { PLANE_RUNWAY, runwayPosition } from '../world/runway.ts';
import { createActorStressBenchmark } from './actor-stress.ts';
import type { PerformanceTrace } from './trace.ts';

export const VEHICLE_STRESS_MODE = 'vehicle-stress';
export const VEHICLE_STRESS_CENTER = PLANE_RUNWAY.center;
const SCALE = .84, SPEED = 1.05;
// Each complete group of ten has exactly the same six-model proportions.
const GROUP = [LAND_CARS[0], SERVICE_VEHICLES[1], LAND_CARS[1], LAND_CARS[2],
  SERVICE_VEHICLES[0], LAND_CARS[0], SERVICE_VEHICLES[2], LAND_CARS[1], LAND_CARS[2], LAND_CARS[0]] as const;

export function vehicleStressPose(index: number, seconds: number) {
  // Rotate each group to avoid lining up identical models across all five lanes.
  const definition = GROUP[(index + Math.floor(index / GROUP.length) * 3) % GROUP.length]!;
  // Spread the 10/20-car subsets over the same five runway lanes as the full fleet.
  const slot = index * 17 % 50;
  const lane = Math.floor(slot / 10), column = slot % 10, direction = lane % 2 === 0 ? 1 : -1;
  const along = (column - 4.5) * 10.2 + direction * (Math.min(12.5, Math.max(0, seconds)) - 6.25) * SPEED;
  const point = runwayPosition(along, (lane - 2) * 2.9);
  return { definition, position: [point.x, .044, point.z] as const,
    yaw: PLANE_RUNWAY.yaw + (direction === 1 ? 0 : Math.PI), scale: SCALE };
}

export function vehicleStressCamera(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  const distance = 123, pitchDegrees = 84;
  const fov = Math.max(12, 360 / Math.PI * Math.atan(62 / (distance * Math.max(1, aspect))));
  return { distance, pitchDegrees, fov, yaw: PLANE_RUNWAY.yaw - (aspect >= 1 ? Math.PI / 2 : 0) };
}

export function createVehicleStressBenchmark(host: HTMLElement, trace: PerformanceTrace, canvas: HTMLCanvasElement,
  readView: () => { width: number; height: number; dpr: number },
  scene: Pick<MainScene, 'addVehicle' | 'moveVehicle' | 'getSnapshot'>, worldReady: () => boolean,
  camera: ReturnType<typeof vehicleStressCamera>) {
  return createActorStressBenchmark(host, trace, canvas, readView, worldReady, {
    title: 'Vehicle stress test', key: 'vehicles', noun: 'vehicles', scene: 'main-island-airstrip', slug: 'vehicle-stress',
    instructions: 'Airstrip · 10 → 20 → 50 → 10 vehicles, including buses and vans.',
    camera: { target: VEHICLE_STRESS_CENTER, ...camera },
    workloadNote: 'Uses the real moving vehicle models and exterior renderer, driven along five scripted lanes. The mix is identical in each group of ten. No traffic AI, wheel physics, collisions, drivers or normal save.',
    prepare(count) {
      const fleet: Record<string, number> = {};
      const cars = Array.from({ length: count }, (_, index) => {
        const { definition, position, yaw, scale } = vehicleStressPose(index, 0);
        const id = `traffic:benchmark:${index}`;
        fleet[definition.id] = (fleet[definition.id] ?? 0) + 1;
        const radius = definition.size[2] * scale * .6;
        const [x, , z] = position;
        const art = scene.addVehicle({ id, model: definition.model, position, yaw,
          scale: [scale, scale, scale], bounds: { min: { x: x - radius, z: z - radius }, max: { x: x + radius, z: z + radius } } },
        definition.size.map(m => m * scale) as [number, number, number]);
        return { id, model: definition.model, art };
      });
      return {
        fleet,
        readiness() {
          const art = scene.getSnapshot().scenery;
          if (cars.some(car => art.models[car.model] === 'unavailable')) return 'unavailable';
          const installed = new Set(art.placed);
          return cars.every(car => art.models[car.model] === 'ready' && installed.has(car.id)) ? 'ready' : 'pending';
        },
        render(seconds) {
          cars.forEach(({ id }, index) => {
            const { position, yaw } = vehicleStressPose(index, seconds);
            scene.moveVehicle(id, position, yaw);
          });
        },
        dispose() { for (const car of cars) car.art.dispose(); },
      };
    },
  });
}
