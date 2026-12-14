import { box } from './room-boxes.ts';
import type { RoomBox } from './interiors.ts';
import type { Bounds, Point } from './island.ts';
import type { ResidentPose } from '../pedestrians/index.ts';

export type FixedAmbientActor = Readonly<{
  id: string;
  role: 'musician' | 'listener' | 'vendor' | 'shopper' | 'beachgoer' | 'jogger' | 'child';
  pose: ResidentPose;
}>;
export type FixedAmbientSite = Readonly<{
  id: string;
  anchor: Point;
  bounds: Bounds;
  boxes: readonly RoomBox[];
  sample(seconds: number): readonly FixedAmbientActor[];
}>;

const TAU = 2 * Math.PI;
function authored(id: string, x: number, z: number, width: number, depth: number,
  build: (prop: (color: string, dx: number, dz: number, w: number, d: number, h: number, bottom?: number) => void,
    actor: (name: string, role: FixedAmbientActor['role'], pose: ResidentPose) => FixedAmbientActor) =>
    (seconds: number) => readonly FixedAmbientActor[]): FixedAmbientSite {
  const boxes: RoomBox[] = [];
  const sample = build((color, dx, dz, w, d, h, bottom = .026) =>
    boxes.push(box(color, x + dx, z + dz, w, d, h, false, bottom)),
  (name, role, pose) => ({ id: id + ':' + name, role, pose: { ...pose, x: x + pose.x, z: z + pose.z } }));
  return {
    id, anchor: { x, z },
    bounds: { min: { x: x - width / 2, z: z - depth / 2 }, max: { x: x + width / 2, z: z + depth / 2 } },
    boxes, sample,
  };
}

function idle(x: number, z: number, yaw: number, seconds: number): ResidentPose {
  return { x, z, yaw, seconds, motion: 'idle' };
}
function orbit(x: number, z: number, width: number, depth: number, t: number, seconds: number,
  motion: 'walk' | 'run'): ResidentPose {
  return {
    x: x + Math.cos(t) * width, z: z + Math.sin(t) * depth,
    yaw: Math.atan2(-Math.sin(t) * width, Math.cos(t) * depth), seconds, motion,
  };
}

// Fixed locations on the original island. Props are scenic only: no bodies,
// interactions, persistent visitors or new requests to the terrain streamer.
export const FIXED_AMBIENT_SITES = [
  authored('harbor-musician', 305, -196, 6, 6, (prop, actor) => {
    prop('#af6d51', 0, 0, 2.85, 2.24, .016);
    for (const x of [-.54, .54]) prop('#2e4c47', x, .37, .09, .09, .91);
    prop('#263635', 0, .37, 1.49, .49, .16, .91);
    for (let i = 0; i < 13; i++) {
      const x = (i - 6) * .101;
      prop('#f5ead8', x, .38, .091, .32, .03, 1.07);
      if (i % 3 !== 2) prop('#263635', x + .043, .454, .048, .17, .032, 1.1);
    }
    // Spare instrument case open on the rug.
    prop('#3b5752', 1.03, .31, .45, .90, .10, .047);
    prop('#d4a675', 1.03, .31, .35, .76, .015, .147);
    return seconds => [
      actor('keys', 'musician', { ...idle(0, -.12, 0, seconds), ambientPose: 'keys' }),
      actor('audience', 'listener', idle(-.65, 1.70, Math.PI - .28, seconds + .5)),
    ];
  }),
  authored('boulevard-market', 222, -134, 9, 7, (prop, actor) => {
    prop('#b9a887', 0, 0, 6.2, 4.65, .022);
    for (const x of [-1.57, 1.57]) for (const z of [-1.37, .80]) prop('#704735', x, z, .13, .13, 2.39);
    for (let i = 0; i < 8; i++) prop(i % 2 ? '#f5d894' : '#757cb0', (i - 3.5) * .455, -.27, .455, 2.65, .14, 2.40);
    prop('#704735', 0, .56, 2.90, .65, .82);
    prop('#d19d62', 0, .56, 3.04, .78, .12, .846);
    for (const x of [-.97, 0, .97]) {
      prop('#704735', x, .54, .78, .47, .12, .96);
      for (let i = 0; i < 5; i++) prop(x < 0 ? '#e79d52' : x > 0 ? '#a84e55' : '#9aac62',
        x + (i - 2) * .125, .54 + (i % 2 - .5) * .175, .115, .121, .095, 1.08);
    }
    return seconds => {
      const elapsed = seconds % 10;
      return [
        actor('seller', 'vendor', { ...idle(0, -.41, 0, seconds), shopPose: 'serve' }),
        actor('buyer', 'shopper', elapsed < 4
          ? { ...idle(-1.06, 1.43, Math.PI, seconds), shopPose: 'order' }
          : orbit(-1.06, 1.98, 1.02, .55, -Math.PI / 2 + (elapsed - 4) * TAU / 6, seconds, 'walk')),
      ];
    };
  }),
  authored('south-beachgoers', 276, 30, 9, 5, (prop, actor) => {
    for (const [x, z, hue] of [[-1.6, -.30, '#448d90'], [1.32, .15, '#cf7059']] as const) {
      for (let i = 0; i < 6; i++) prop(i % 2 ? '#f4e3bf' : hue, x, z + (i - 2.5) * .29, .89, .29, .014);
    }
    // Small square striped sunshade, set back from the waterline.
    prop('#795443', .06, -.86, .075, .075, 1.63);
    for (let i = 0; i < 5; i++) prop(i % 2 ? '#f4e3bf' : '#cf7059', .06 + (i - 2) * .38, -.86, .38, 1.65, .08, 1.64);
    prop('#448d90', 2.07, .16, .43, .37, .34);
    prop('#f4e3bf', 2.07, .16, .46, .40, .07, .366);
    return seconds => [
      actor('on-towel', 'beachgoer', { ...idle(-1.62, -.26, .32, seconds), ambientPose: 'picnic' }),
      actor('at-shore', 'beachgoer', orbit(.88, 1.35, 1.14, .59, seconds * .59, seconds, 'walk')),
    ];
  }),
  authored('coast-joggers', 220, 15, 20, 8, (_prop, actor) => seconds =>
    [0, 1, 2].map((i) => actor(String(i), 'jogger',
      orbit(0, 0, 8.5, 2.55, seconds * .43 - i * .29, seconds + i * .41, 'run')))),
  authored('neighborhood-playground', 317, -150, 9, 8, (prop, actor) => {
    prop('#c4a570', 0, 0, 5.85, 5.75, .02);
    for (const x of [-1.22, 1.22]) for (const z of [-1.86, -.65]) prop('#b7644b', x, z, .14, .14, 1.82);
    for (let i = 0; i < 6; i++) prop('#4a8891', -1.26 + i * .51, -1.26, .11, 1.44, .12, 1.85);
    for (const z of [-1.86, -.65]) prop('#4a8891', 0, z, 2.63, .14, .16, 1.81);
    for (let i = 0; i < 5; i++) {
      const z = .35 + i * .45;
      for (const x of i % 2 ? [-.41, .06] : [-.17])
        prop(i % 2 ? '#ece3b3' : '#b7644b', x, z, .41, .40, .014, .047);
    }
    prop('#a97a53', -1.98, .59, .22, 1.65, .10, .52);
    for (const z of [0, 1.2]) prop('#895c47', -1.98, z, .18, .16, .48, .046);
    return seconds => {
      // Both children stay on the soft pad; the hop starts and lands inside it.
      const hop = Math.max(0, Math.sin(seconds * Math.PI * 2.5)) * .19;
      return [
        actor('hopscotch', 'child', { ...idle(-.18, 1.23 + Math.sin(seconds * 1.4) * .70, 0, seconds),
          ambientScale: .65, footY: .06 + hop, ambientPose: 'hop' }),
        actor('playmate', 'child', { ...orbit(1.46, 1.12, .59, .91, seconds * 1.8, seconds + .35, 'run'), ambientScale: .70 }),
      ];
    };
  }),
] as const;
