import { BEACH_LIFE_SITES, type BeachUmbrella } from './beach-life.ts';
import { MOTEL, motelPoint } from './motel.ts';
import { HOSPITAL } from './hospital.ts';
import { PORTSIDE } from './portside.ts';
import { WIND_FARM } from './wind-farm.ts';
import { QUARRY, quarryPolar } from './quarry.ts';
import { COAST_GUARD } from './coast-guard.ts';
import { VILLAGE } from './village.ts';
import { COURTHOUSE } from './courthouse.ts';
import { PALM_RIDGE } from './palm-ridge.ts';
import { RESERVOIR, reservoirHeightAt, reservoirPolar } from './reservoir.ts';
import type { LightPhase } from '../rendering/day-night.ts';
import { box } from './room-boxes.ts';
import type { RoomBox } from './interiors.ts';
import type { Bounds, Point } from './island.ts';
import type { ResidentPose } from '../pedestrians/index.ts';

export type FixedAmbientActor = Readonly<{
  id: string;
  role: 'musician' | 'listener' | 'vendor' | 'shopper' | 'beachgoer' | 'jogger' | 'child' | 'officer';
  pose: ResidentPose;
}>;
export type AmbientConditions = Readonly<{ phase?: LightPhase; raining?: boolean }>;
export type FixedAmbientSite = Readonly<{
  id: string;
  anchor: Point;
  bounds: Bounds;
  boxes: readonly RoomBox[];
  umbrellas?: readonly BeachUmbrella[];
  sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[];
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
  ...BEACH_LIFE_SITES,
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
  // F116 Palms Motel: night clerk, a pool guest and a courtyard stroller.
  // Scenic only; buying and the suite live in main.ts.
  {
    id: 'palms-motel', anchor: MOTEL.center, bounds: MOTEL.bounds, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      const clerkAt = motelPoint(-8.95, .5);
      const clerk: FixedAmbientActor = { id: 'palms-motel:clerk', role: 'vendor',
        pose: { ...clerkAt, yaw: Math.atan2(.9397, -.3420), seconds, motion: 'idle', shopPose: 'serve' } };
      if (phase === 'night') return [clerk];
      const poolAt = motelPoint(-5.6, -.35);
      // Rectangular courtyard loop east of the pool, in motel-local coords.
      const loop = 2 * (7.5 + 11.8), travelled = (seconds * 1.15) % loop;
      const leg = travelled < 7.5 ? [ .5 + travelled, -9.3, 1, 0 ]
        : travelled < 19.3 ? [ 8, -9.3 + travelled - 7.5, 0, 1 ]
        : travelled < 26.8 ? [ 8 - (travelled - 19.3), 2.5, -1, 0 ]
        : [ .5, 2.5 - (travelled - 26.8), 0, -1 ];
      const strollerAt = motelPoint(leg[0]!, leg[1]!);
      const dirX = leg[2]! * .9397 + leg[3]! * .3420;
      const dirZ = leg[2]! * -.3420 + leg[3]! * .9397;
      return [
        clerk,
        ...(conditions?.raining ? [] : [{ id: 'palms-motel:pool-guest', role: 'beachgoer' as const,
          pose: { ...poolAt, yaw: Math.PI, seconds: seconds + 2, motion: 'idle' as const, ambientPose: 'picnic' as const } }]),
        { id: 'palms-motel:stroller', role: 'shopper' as const,
          pose: { ...strollerAt, yaw: Math.atan2(dirX, dirZ), seconds, motion: 'walk' as const } },
      ];
    },
  },
  // F121 Portside Works: gate guard around the clock, dock and factory
  // hands, a yard walker and a warehouse picker by day; the yard
  // thins to the guard and one walker at night. Scenic only; the
  // delivery handover points live in world/deliveries.ts.
  {
    id: 'portside-works', anchor: PORTSIDE.center, bounds: PORTSIDE.bounds, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      const guard: FixedAmbientActor = { id: 'portside-works:guard', role: 'vendor',
        pose: { x: 259.4, z: -172.8, yaw: Math.PI, seconds, motion: 'idle', shopPose: 'serve' } };
      const loop = (x1: number, z1: number, x2: number, z2: number, speed: number,
        offset: number) => {
        const w = x2 - x1, d = z2 - z1, total = 2 * (w + d);
        const travelled = (seconds * speed + offset) % total;
        const leg = travelled < w ? [x1 + travelled, z1, 1, 0]
          : travelled < w + d ? [x2, z1 + travelled - w, 0, 1]
          : travelled < 2 * w + d ? [x2 - (travelled - w - d), z2, -1, 0]
          : [x1, z2 - (travelled - 2 * w - d), 0, -1];
        return { x: leg[0]!, z: leg[1]!, yaw: Math.atan2(leg[2]!, leg[3]!) };
      };
      const yard = loop(260, -148.6, 272, -145.4, phase === 'night' ? .8 : 1.25, 0);
      const yardWalker: FixedAmbientActor = { id: 'portside-works:yard-walker',
        role: 'shopper', pose: { ...yard, seconds: seconds + 1, motion: 'walk' } };
      if (phase === 'night') return [guard, yardWalker];
      const pickerAt = loop(258.5, -162.8, 266.2, -159.8, 1.05, 7);
      const cast: FixedAmbientActor[] = [
        guard, yardWalker,
        { id: 'portside-works:dock-hand', role: 'vendor',
          pose: { x: 266.1, z: -154.7, yaw: Math.PI, seconds: seconds + 2,
            motion: 'idle', shopPose: 'serve' } },
        { id: 'portside-works:picker', role: 'shopper',
          pose: { ...pickerAt, seconds: seconds + 3, motion: 'walk' } },
      ];
      if (phase === 'day' && !conditions?.raining) cast.push(
        { id: 'portside-works:factory-hand', role: 'vendor',
          pose: { x: 291.2, z: -160.5, yaw: 0, seconds: seconds + 4,
            motion: 'idle', shopPose: 'serve' } },
        { id: 'portside-works:office-clerk', role: 'shopper',
          pose: { x: 284.7, z: -156.9, yaw: 0, seconds: seconds + 5, motion: 'idle' } });
      return cast;
    },
  },
  // F117 town hospital: a paramedic at the entrance desk around the
  // clock, a visitor crossing the forecourt and a patient in the garden
  // by day. Scenic only; treatment and respawn live in main.ts.
  {
    id: 'town-hospital', anchor: HOSPITAL.center, bounds: HOSPITAL.bounds, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      const paramedic: FixedAmbientActor = { id: 'town-hospital:paramedic', role: 'vendor',
        pose: { x: 252.4, z: 27.6, yaw: 0, seconds, motion: 'idle', shopPose: 'serve' } };
      if (phase === 'night') return [paramedic];
      // Rectangular garden loop west of the entrance walk.
      const loop = 2 * (4 + 6), travelled = (seconds * 1.1) % loop;
      const leg = travelled < 4 ? [242 + travelled, 27.5, 1, 0]
        : travelled < 10 ? [246, 27.5 + travelled - 4, 0, 1]
        : travelled < 14 ? [246 - (travelled - 10), 33.5, -1, 0]
        : [242, 33.5 - (travelled - 14), 0, -1];
      return [
        paramedic,
        ...(conditions?.raining ? [] : [{ id: 'town-hospital:visitor', role: 'shopper' as const,
          pose: { x: leg[0]!, z: leg[1]!, yaw: Math.atan2(leg[2]!, leg[3]!),
            seconds: seconds + 1, motion: 'walk' as const } }]),
        { id: 'town-hospital:patient', role: 'beachgoer',
          pose: { x: 239.9, z: 30, yaw: Math.PI / 2, seconds: seconds + 3,
            motion: 'idle', ambientPose: 'picnic' } },
      ];
    },
  },
  // F122 North Ridge Wind Farm: two technicians work the substation
  // yard by day; the farm runs unmanned at night and in the rain the
  // walker shelters, leaving the switch-shed hand alone.
  {
    id: 'wind-farm-crew', anchor: WIND_FARM.substation,
    bounds: { min: { x: 658, z: -234 }, max: { x: 670, z: -224 } }, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      if (phase === 'night') return [];
      const technician: FixedAmbientActor = { id: 'wind-farm:technician', role: 'vendor',
        pose: { x: 665.2, z: -226.2, yaw: Math.PI, seconds, motion: 'idle',
          shopPose: 'serve' } };
      if (conditions?.raining) return [technician];
      // Ping-pong along the yard's south strip, clear of shed and tanks.
      const span = 8, travelled = (seconds * 1.15) % (2 * span);
      const eastbound = travelled < span;
      const x = eastbound ? 660 + travelled : 668 - (travelled - span);
      return [
        technician,
        { id: 'wind-farm:walker', role: 'shopper',
          pose: { x, z: -225.4, yaw: eastbound ? Math.PI / 2 : -Math.PI / 2,
            seconds: seconds + 1, motion: 'walk' } },
      ];
    },
  },
  // F123 Heron Pit Quarry: two hands work the east yard apron by
  // day, one at the office/weighbridge and one walking the apron
  // arc; the pit is unmanned at night and in rain only the office
  // hand stays.
  {
    id: 'quarry-crew', anchor: QUARRY.yard,
    bounds: { min: { x: 928, z: -45 }, max: { x: 948, z: 6 } }, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      if (phase === 'night') return [];
      const handAt = quarryPolar(.42, 1.07);
      const hand: FixedAmbientActor = { id: 'quarry:hand', role: 'vendor',
        pose: { x: handAt.x, z: handAt.z, yaw: Math.PI,
          seconds, motion: 'idle', shopPose: 'serve' } };
      if (conditions?.raining) return [hand];
      const span = .5, travelled = (seconds * .03) % (2 * span);
      const southbound = travelled < span;
      const theta = .18 + (southbound ? travelled : 2 * span - travelled);
      const at = quarryPolar(theta, 1.1);
      return [
        hand,
        { id: 'quarry:walker', role: 'shopper',
          pose: { x: at.x, z: at.z, yaw: southbound ? 0 : Math.PI,
            seconds: seconds + 1, motion: 'walk' } },
      ];
    },
  },
  // F124 Heron Coast Guard Station: gate guard around the clock,
  // a mechanic at the hangar door and an apron walker by day; at
  // night only the guard stays, in rain the walker shelters.
  {
    id: 'coast-guard-crew', anchor: COAST_GUARD.center,
    bounds: { min: { x: 982, z: -498 }, max: { x: 1054, z: -450 } }, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      const guard: FixedAmbientActor = { id: 'coast-guard:guard', role: 'vendor',
        pose: { x: 1005.5, z: -453.5, yaw: 0, seconds, motion: 'idle',
          shopPose: 'serve' } };
      if (phase === 'night') return [guard];
      const mechanic: FixedAmbientActor = { id: 'coast-guard:mechanic', role: 'vendor',
        pose: { x: 1014.5, z: -483, yaw: -Math.PI / 2, seconds: seconds + 2,
          motion: 'idle', shopPose: 'serve' } };
      if (conditions?.raining) return [guard, mechanic];
      const span = 24, travelled = (seconds * 1.15) % (2 * span);
      const eastbound = travelled < span;
      const x = eastbound ? 1006 + travelled : 1030 - (travelled - span);
      return [
        guard, mechanic,
        { id: 'coast-guard:walker', role: 'shopper',
          pose: { x, z: -455.5, yaw: eastbound ? Math.PI / 2 : -Math.PI / 2,
            seconds: seconds + 1, motion: 'walk' } },
      ];
    },
  },
  // F125 Heron Village: shopkeeper on the forecourt, a customer
  // pacing the plaza path and a gardener on the green by day;
  // the village sleeps at night and rain leaves the keeper alone.
  {
    id: 'heron-village', anchor: VILLAGE.shop,
    bounds: { min: { x: 834.2, z: -232 }, max: { x: 852, z: -214 } }, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      if (phase === 'night') return [];
      const keeper: FixedAmbientActor = { id: 'village:keeper', role: 'vendor',
        pose: { x: 834.5, z: -230.5, yaw: Math.PI / 4, seconds, motion: 'idle',
          shopPose: 'serve' } };
      if (conditions?.raining) return [keeper];
      const span = 16, travelled = (seconds * 1.05) % (2 * span);
      const eastbound = travelled < span;
      const x = eastbound ? 835 + travelled : 851 - (travelled - span);
      return [
        keeper,
        { id: 'village:customer', role: 'shopper',
          pose: { x, z: -219, yaw: eastbound ? Math.PI / 2 : -Math.PI / 2,
            seconds: seconds + 1, motion: 'walk' } },
        { id: 'village:gardener', role: 'beachgoer',
          pose: { x: 843, z: -215, yaw: Math.PI, seconds: seconds + 2,
            motion: 'idle', ambientPose: 'picnic' } },
      ];
    },
  },
  // F126 courthouse/police HQ: a uniformed officer holds the HQ
  // entrance around the clock, a clerk crosses the plaza and a
  // visitor waits by the flags by day, a second officer walks the
  // cruiser yard; rain shelters the clerk and visitor.
  {
    id: 'courthouse-complex', anchor: COURTHOUSE.center,
    bounds: { min: { x: 1083, z: -164 }, max: { x: 1109, z: -126.8 } }, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      const duty: FixedAmbientActor = { id: 'courthouse:duty-officer', role: 'officer',
        pose: { x: 1093.8, z: -149.6, yaw: Math.PI, seconds, motion: 'idle',
          shopPose: 'serve' } };
      if (phase === 'night') return [duty];
      const span = 14, travelled = (seconds * 1.05) % (2 * span);
      const eastbound = travelled < span;
      const yardOfficer: FixedAmbientActor = { id: 'courthouse:yard-officer', role: 'officer',
        pose: { x: eastbound ? 1095 + travelled * .7 : 1104.8 - (travelled - span) * .7,
          z: -130.5, yaw: eastbound ? Math.PI / 2 : -Math.PI / 2,
          seconds: seconds + 3, motion: 'walk' } };
      if (conditions?.raining) return [duty, yardOfficer];
      const clerkX = eastbound ? 1089 + travelled : 1103 - (travelled - span);
      return [
        duty, yardOfficer,
        { id: 'courthouse:clerk', role: 'shopper',
          pose: { x: clerkX, z: -152.5, yaw: eastbound ? Math.PI / 2 : -Math.PI / 2,
            seconds: seconds + 1, motion: 'walk' } },
        { id: 'courthouse:visitor', role: 'listener',
          pose: { x: 1098.2, z: -157.8, yaw: 0, seconds: seconds + 2,
            motion: 'idle' } },
      ];
    },
  },
  // F127 Palm Ridge summit: a visitor at the telescope facing the
  // west sunset, one pacing the deck and one at the info board by
  // day; rain and night leave a single watcher on the deck.
  {
    id: 'palm-ridge-summit', anchor: PALM_RIDGE.center,
    bounds: { min: { x: PALM_RIDGE.deck.x - 9, z: PALM_RIDGE.deck.z - 9 },
      max: { x: PALM_RIDGE.deck.x + 9, z: PALM_RIDGE.deck.z + 9 } }, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      const deckY = PALM_RIDGE.deck.y;
      const watcher: FixedAmbientActor = { id: 'palm-ridge:watcher', role: 'listener',
        pose: { x: PALM_RIDGE.telescope.x + 1.1, z: PALM_RIDGE.telescope.z,
          footY: deckY, yaw: -Math.PI / 2, seconds, motion: 'idle' } };
      if (phase === 'night' || conditions?.raining) return [watcher];
      const span = 9, travelled = (seconds * 1.0) % (2 * span);
      const eastbound = travelled < span;
      return [
        watcher,
        { id: 'palm-ridge:stroller', role: 'shopper',
          pose: { x: PALM_RIDGE.deck.x - 4.5 + (eastbound ? travelled : 2 * span - travelled),
            z: PALM_RIDGE.deck.z + 5.2, footY: deckY,
            yaw: eastbound ? Math.PI / 2 : -Math.PI / 2,
            seconds: seconds + 1, motion: 'walk' } },
        { id: 'palm-ridge:reader', role: 'listener',
          pose: { x: PALM_RIDGE.infoBoard.x, z: PALM_RIDGE.infoBoard.z + 1.1,
            footY: deckY, yaw: Math.PI, seconds: seconds + 2, motion: 'idle' } },
      ];
    },
  },
  // F128 Heron Reservoir: an angler on the fishing jetty and a
  // walker pacing the dam crest road by day, a visitor at the dam
  // viewpoint; rain and night leave the angler alone on the jetty.
  {
    id: 'heron-reservoir', anchor: RESERVOIR.center,
    bounds: { min: { x: 958, z: -80 }, max: { x: 1058, z: 2 } }, boxes: [],
    sample(seconds: number, conditions?: AmbientConditions): readonly FixedAmbientActor[] {
      const phase = conditions?.phase ?? 'day';
      const angler: FixedAmbientActor = { id: 'reservoir:angler', role: 'listener',
        pose: { x: 999.0, z: -58.2,
          footY: RESERVOIR.jetty.y, yaw: 0, seconds, motion: 'idle',
          fishingLift: .25 + .2 * Math.sin(seconds * .7) } };
      if (phase === 'night' || conditions?.raining) return [angler];
      const span = .75, travelled = (seconds * .02) % (2 * span);
      const eastbound = travelled < span;
      const theta = eastbound ? 1.1 + travelled : 1.1 + 2 * span - travelled;
      const crest = reservoirPolar(theta, .94);
      return [
        angler,
        { id: 'reservoir:dam-walker', role: 'shopper',
          pose: { x: crest.x, z: crest.z, footY: reservoirHeightAt(crest),
            yaw: eastbound ? -theta : Math.PI - theta,
            seconds: seconds + 1, motion: 'walk' } },
        { id: 'reservoir:viewer', role: 'listener',
          pose: { x: RESERVOIR.damViewpoint.x - 1.6,
            z: RESERVOIR.damViewpoint.z + 1.2,
            footY: reservoirHeightAt(RESERVOIR.damViewpoint),
            yaw: -1.94, seconds: seconds + 2, motion: 'idle' } },
      ];
    },
  },
] as const;
