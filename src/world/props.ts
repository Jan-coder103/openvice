import { createParkingPlan } from './parking.ts';
import type { PropDefinition } from '../props/index';
import { isVegetationFootprintClear, surfaceAt } from './island.ts';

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

// F149: residency thresholds live in the shared prop policy
// (props/policy.ts) consumed by both runtimes; re-exported here for
// the original-world callers/tests.
export { canEvictProp, isPropInView, wantsProp } from '../props/policy.ts';
