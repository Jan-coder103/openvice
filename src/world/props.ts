import { createParkingPlan } from './parking.ts';
import type { PropDefinition } from '../props/index';
import { isVegetationFootprintClear, surfaceAt } from './island.ts';
import type { Bounds } from './island';

/** A bounded roadside group on the grass beyond an existing pull-off. */
export function createPropSites(seed: string, get: (id: string) => PropDefinition) {
  const bay = createParkingPlan(seed).sites.find(s => s.id === 'parked:4');
  if (!bay) throw new Error('Missing prop parking approach.');
  return ['street-light','rail-fence','wheelie-bin'].map((id,i) => {
    const definition=get(id), distance=8+i*6;
    const x=bay.pose.position[0]+Math.sin(bay.pose.yaw)*distance;
    const z=bay.pose.position[2]+Math.cos(bay.pose.yaw)*distance;
    const half=2.2;
    if(surfaceAt({x,z})!=='grass' || !isVegetationFootprintClear({min:{x:x-half,z:z-half},max:{x:x+half,z:z+half}})) {
      throw new Error('Unsafe prop site.');
    }
    return {id:`prop:${id}`,definition,position:{x,y:.03,z},yaw:bay.pose.yaw};
  });
}

type GroundPoint = { readonly x: number; readonly z: number };
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const inPaddedView = (p: GroundPoint, view: Bounds, padding: number) =>
  p.x >= view.min.x - padding && p.x <= view.max.x + padding &&
  p.z >= view.min.z - padding && p.z <= view.max.z + padding;

/** Conservative art visibility from the projected ground view. */
export function isPropInView(p: GroundPoint, view: Bounds): boolean {
  return inPaddedView(p, view, 12);
}

/** Prefetch beyond the projected ground view, including the silhouette of a tall light. */
export function wantsProp(player: GroundPoint, home: GroundPoint, view: Bounds): boolean {
  return distance(player, home) <= 60 || inPaddedView(home, view, 20);
}

/** Keep both a displaced body and its origin offscreen and distant before resetting. */
export function canEvictProp(player: GroundPoint, home: GroundPoint, live: GroundPoint, rendered: GroundPoint,
  view: Bounds): boolean {
  return [home, live, rendered].every(p => distance(player, p) > 76 && !inPaddedView(p, view, 26));
}
