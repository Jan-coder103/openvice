import { sampleIsland, type Point } from './island.ts';
import { box } from './room-boxes.ts';
import type { RoomBox } from './interiors.ts';
import type { FixedAmbientActor, FixedAmbientSite } from './ambient-scenes.ts';
import type { ResidentPose } from '../pedestrians/index.ts';

export type BeachUmbrella = Point & Readonly<{ radius: number; color: string }>;
const cream = '#fff2d6', teal = '#277f86', coral = '#cb654d', navy = '#315262';

/** Inputs are setbacks from the real shoreline so scenes follow, not redraw, the beach. */
function pocket(id: string, centerX: number, colors: readonly [string, string]): FixedAmbientSite {
  const shore = (x: number) => sampleIsland(x).ocean;
  const at = (offset: number, setback: number): Point => {
    const x = centerX + offset;
    return { x, z: shore(x) - setback };
  };
  const boxes: RoomBox[] = [];
  const umbrellas: BeachUmbrella[] = [];
  for (const [i, offset] of [-2.48, 1.63].entries()) {
    const color = colors[i]!;
    umbrellas.push({ ...at(offset, 5.82), radius: 1.27, color });
    const towel = at(offset + .36, 5.39);
    boxes.push(box(cream, towel.x, towel.z, 1.05, 2.24, .025, false, .021));
    for (let j = 0; j < 5; j++) {
      boxes.push(box(color, towel.x, towel.z + (j - 2) * .419, 1.01, .207, .011, false, .045));
    }
    const bag = at(offset + 1.03, 5.46);
    boxes.push(box(navy, bag.x, bag.z, .41, .37, .30, false, .035),
      box(cream, bag.x, bag.z, .31, .12, .09, false, .33));
  }
  const cooler = at(-.26, 5.27);
  boxes.push(box(teal, cooler.x, cooler.z, .63, .49, .36, false, .023),
    box(cream, cooler.x, cooler.z, .68, .53, .067, false, .383));
  const anchor = at(0, 4.9);
  const corners = [
    ...boxes.flatMap(({position,halfExtents}) => [{x:position.x-halfExtents.x,z:position.z-halfExtents.z},
      {x:position.x+halfExtents.x,z:position.z+halfExtents.z}]),
    ...umbrellas.flatMap(({x,z,radius})=>[{x:x-radius,z:z-radius},{x:x+radius,z:z+radius}]),
    ...[-3.4,2.1].flatMap(x=>[at(x,1.52),at(x,3.8)]),
  ];
  const bounds = {
    min: {x:Math.min(...corners.map(p=>p.x)),z:Math.min(...corners.map(p=>p.z))},
    max: {x:Math.max(...corners.map(p=>p.x)),z:Math.max(...corners.map(p=>p.z))},
  };
  const actor = (name: string, pose: ResidentPose): FixedAmbientActor =>
    ({id:id+':'+name,role:'beachgoer',pose});
  function stroll(seconds: number, name: string, along: number, inset: number, period: number, offset: number) {
    const t = seconds * 2 * Math.PI / period + offset;
    const point = at(along + Math.sin(t) * 1.26, inset + Math.cos(t) * .27);
    const next = at(along + Math.sin(t + .015) * 1.26, inset + Math.cos(t + .015) * .27);
    return actor(name,{...point, yaw:Math.atan2(next.x-point.x,next.z-point.z),seconds,motion:'walk'});
  }
  return {
    id, anchor, bounds, boxes, umbrellas,
    sample(seconds, conditions) {
      const phase = conditions?.phase ?? 'day';
      const shoreWalker = stroll(seconds,'shore-walker',-2.0,1.84,11,.5);
      const seated = actor('on-towel',{...at(-2.12,5.39),yaw:.21,seconds,motion:'idle',ambientPose:'picnic'});
      if (conditions?.raining) return phase === 'night' ? [] : [seated];
      if (phase === 'night') return [shoreWalker];
      if (phase !== 'day') return [seated, shoreWalker];
      return [seated, shoreWalker, stroll(seconds,'sand-pacer',.72,3.0,8,2.1)];
    },
  };
}

export const BEACH_LIFE_SITES = [
  pocket('south-beachgoers', 279, [teal, coral]), // east of the F117 hospital grounds
  pocket('east-beachgoers', 329, [coral, '#5d79a5']),
] as const;
