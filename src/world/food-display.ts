import type { SceneryPlacement } from './scenery.ts';

const models = {
  burger: ['hamburger-060fd6', .058, .058],
  hotdog: ['hotdog-4e86d3', .088, .033],
  muffin: ['muffin-e3bd16', .047, .047],
  baguette: ['baguette-4eb3a2', .313, .049],
} as const;

export type FoodModel = typeof models[keyof typeof models][0];

/** The registered GLBs sit at y=0. Batch identical items within one display. */
export function foodDisplay(site: string, food: keyof typeof models,
  spots: readonly (readonly [x: number, y: number, z: number, scale: number, yaw: number])[]): readonly SceneryPlacement[] {
  const [model, xRadius, zRadius] = models[food];
  return spots.map(([x, y, z, scale, yaw], i) => {
    const rx = scale * (Math.abs(Math.cos(yaw)) * xRadius + Math.abs(Math.sin(yaw)) * zRadius);
    const rz = scale * (Math.abs(Math.sin(yaw)) * xRadius + Math.abs(Math.cos(yaw)) * zRadius);
    return { id: `food:${site}:${food}:${i}`, model, position: [x, y, z], scale: [scale, scale, scale],
      yaw, bounds: { min: { x: x - rx, z: z - rz }, max: { x: x + rx, z: z + rz } },
      staticBatch: `food:${site}:${food}` };
  });
}
