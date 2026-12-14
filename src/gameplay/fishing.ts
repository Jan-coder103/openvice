import type { Point } from '../world/island.ts';
import type { FishingSpot } from '../world/fishing-spots.ts';

export const MAX_CATCHES=999999;
export function isCatchCount(value:unknown):value is number {
  return typeof value === 'number' && Number.isInteger(value) && value>=0 && value<=MAX_CATCHES;
}
export type FishingStage = 'cast'|'waiting'|'bite'|'caught'|'missed';
export type FishingState = Readonly<{spot:FishingSpot; origin:Point; y:number; stage:FishingStage; age:number; nextBite:number}>;
export const fishingPrompts:Readonly<Record<FishingStage,string>>={
  cast:'Casting…', waiting:'Waiting for a bite…', bite:'Reel in!', caught:'Fish caught!', missed:'The fish got away',
};

export function createFishing(onCatch:()=>void) {
  let active:FishingState|undefined;
  let casts=0;
  return {
    interact(spot:FishingSpot|undefined, point:Point, y:number) {
      if (!active && spot) {
        active={spot,origin:{x:point.x,z:point.z},y,stage:'cast',age:0,nextBite:2.6+(casts++%3)*.65};
        return true;
      }
      if (!active) return false;
      if (active.stage==='bite') {
        active={...active,stage:'caught',age:0};
        onCatch();
      } else if (active.stage==='waiting' || active.stage==='cast') {
        active={...active,stage:'missed',age:0};
      }
      return true;
    },
    step(dt:number, point:Point, valid:boolean) {
      if (!active) return;
      if (!valid || Math.hypot(active.origin.x-point.x,active.origin.z-point.z)>.38) {active=undefined;return;}
      active={...active,age:active.age+dt};
      const {age,stage,nextBite}=active;
      if (stage==='cast' && age>=.55) active={...active,stage:'waiting',age:0};
      else if (stage==='waiting' && age>=nextBite) active={...active,stage:'bite',age:0};
      else if (stage==='bite' && age>=2.4) active={...active,stage:'missed',age:0};
      else if ((stage==='caught'||stage==='missed') && age>=1.8) active=undefined;
    },
    state:()=>active,
  };
}
