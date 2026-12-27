import { emitAirport } from './airport.ts';
import { CHARTER_BOXES } from './charter-pier.ts';
import { emitCivic } from './civic-square.ts';
import { emitCoastGuard } from './coast-guard.ts';
import { emitConstruction } from './construction.ts';
import { DEALERSHIP, DEALER_SHOWROOM_BOXES } from './dealership.ts';
import { DOWNTOWN_SHOPS, emitDowntownShops } from './downtown-shops.ts';
import { emitWaterfront } from './downtown-waterfront.ts';
import { emitFarm } from './farm.ts';
import { HOSPITAL, emitHospital } from './hospital.ts';
import { SUITE_FURNITURE, supermarketShelfPrefab } from './island-interiors.ts';
import type { RoomBox } from './interiors.ts';
import { emitLighthouse } from './lighthouse.ts';
import { MOTEL, emitMotel } from './motel.ts';
import { emitPortside } from './portside.ts';
import type { PrefabArt } from './prefab-art.ts';
import { emitPrison } from './prison.ts';
import { emitQuarry } from './quarry.ts';
import { CAFE_PATIO, FOOD_TRUCK, STAND } from './retail-fixtures.ts';
import { emitSkyline, SKYLINE } from './skyline.ts';
import { emitVillage } from './village.ts';
import { emitWindFarm } from './wind-farm.ts';
import { WORKSHOP_BOXES } from './workshop.ts';
import type { Vertex } from './building-art.ts';

type WorldFace = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;

function localPart(category: string, emit: PrefabArt['emit'],
  options: Partial<Pick<PrefabArt, 'frontYaw' | 'surface' | 'interior' | 'access' | 'anchor'>> = {}): PrefabArt {
  return {
    category, origin: [0, 0, 0], access: [], collision: [],
    // The part is centred from its authored faces at export time.
    centered: true, collisionMode: 'mesh', emit, ...options,
  };
}

function worldPart(category: string, emitWorld: (emit: WorldFace) => void,
  options?: Parameters<typeof localPart>[2]): PrefabArt {
  return localPart(category, emit => emitWorld((a, b, c, color, finish) =>
    emit(a, b, c, color, finish === undefined ? undefined : `finish-${finish}`)), options);
}

type ScopedEmitter<Part extends string> = (emit: WorldFace, select?: Part) => void;

function group<Part extends string>(emit: ScopedEmitter<Part>, categories: Record<string, readonly Part[]>) {
  return Object.fromEntries(Object.entries(categories).flatMap(([category, parts]) => parts.map(id =>
    [`procedural-${id}`, worldPart(category, face => emit(face, id))])));
}

function boxParts(category: string, boxes: readonly RoomBox[], options?: Parameters<typeof localPart>[2]): PrefabArt {
  const limits = ({position, halfExtents}: RoomBox) => ({
    min: [position.x - halfExtents.x, position.y - halfExtents.y, position.z - halfExtents.z] as Vertex,
    max: [position.x + halfExtents.x, position.y + halfExtents.y, position.z + halfExtents.z] as Vertex,
  });
  const result = localPart(category, emit => {
    for (const item of boxes) {
      const { min: [l, b, n], max: [r, t, s] } = limits(item);
      const vertices: readonly Vertex[] = [
        [l, b, n], [r, b, n], [r, t, n], [l, t, n],
        [l, b, s], [r, b, s], [r, t, s], [l, t, s],
      ];
      for (const [a, b, c, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3],
        [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]] as const) {
        const part = 'part' in item && item.part === 'cutaway' ? 'roof'
          : 'opacity' in item && typeof item.opacity === 'number' ? `opacity-${Math.round(item.opacity * 100)}` : undefined;
        emit(vertices[a]!, vertices[b]!, vertices[c]!, item.color, part);
        emit(vertices[a]!, vertices[c]!, vertices[d]!, item.color, part);
      }
    }
  }, options);
  return { ...result, collisionMode: 'boxes', collision: boxes.filter(item => item.solid).map(limits) };
}

const publicBuildings = Object.fromEntries(DOWNTOWN_SHOPS.map(shop => [
  `procedural-${shop.id}`,
  worldPart('buildings', emit => emitDowntownShops(emit, shop.id), {
    frontYaw: 0, interior: shop.id, access: [[shop.door.entrance.x, 0, shop.door.entrance.z]],
  }),
]));

const skyline = Object.fromEntries(SKYLINE.buildings.map(building => [
  `procedural-skyline-${building.id}`,
  localPart('buildings', emit => emitSkyline((a, b, c, color, finish, upper) =>
    emit(a, b, c, color, [upper && 'upper', finish !== undefined && `finish-${finish}`].filter(Boolean).join('-') || undefined),
  building.id), { frontYaw: 0 }),
]));

// The same art callbacks produce the main-world geometry and these standalone parts.
export const fixedPrefabArt: Record<string, PrefabArt> = {
  ...Object.fromEntries(Object.entries(SUITE_FURNITURE).map(([id, boxes]) => [
    `procedural-suite-${id}`, boxParts('props/interior', boxes),
  ])),
  'procedural-supermarket-shelf': boxParts('props/interior', supermarketShelfPrefab()),
  'procedural-dealership-showroom': boxParts('buildings', DEALER_SHOWROOM_BOXES, {
    frontYaw: Math.PI, access: [[DEALERSHIP.entrance.x, 0, DEALERSHIP.entrance.z - .5]],
  }),
  ...group(emitAirport, {
    buildings: ['airport-control-tower', 'airport-hangar', 'airport-terminal'],
    'props/street': ['airport-floodlight', 'airport-windsock'],
  }),
  ...group(emitCivic, { 'props/garden': ['civic-fountain', 'civic-pergola', 'civic-planter'], 'props/street': ['civic-bollard'] }),
  ...group(emitCoastGuard, { buildings: ['coast-guard-hangar', 'coast-guard-office', 'coast-guard-watchtower'] }),
  'procedural-coast-guard-rescue-ship': worldPart('vehicles/water',
    emit => emitCoastGuard(emit, 'coast-guard-rescue-ship'), { surface: 'water', frontYaw: Math.PI }),
  ...group(emitConstruction, {
    buildings: ['construction-frame', 'construction-dispatch-cabin', 'construction-storage-shed'],
    'props/industrial': ['construction-crane'],
  }),
  ...publicBuildings,
  ...skyline,
  ...group(emitWaterfront, { 'props/street': ['waterfront-shelter', 'waterfront-path-light'] }),
  ...group(emitFarm, { buildings: ['farm-barn', 'farm-chicken-coop'], 'props/garden': ['farm-water-trough', 'farm-hay-bale'] }),
  ...group(emitHospital, {
    buildings: ['hospital-main', 'hospital-emergency-annex'], 'props/street': ['hospital-sign'],
  }),
  'procedural-hospital-entrance': worldPart('buildings', face => emitHospital(face, 'hospital-entrance'), {
    frontYaw: 0, access: [[HOSPITAL.entrance.x, 0, HOSPITAL.entrance.z]],
  }),
  'procedural-lighthouse': worldPart('buildings', emitLighthouse, { frontYaw: -Math.PI / 2 }),
  ...group(emitMotel, {
    buildings: ['motel-main-wing'],
    'props/garden': ['motel-pool'], 'props/street': ['motel-sign'],
  }),
  'procedural-motel-reception': worldPart('buildings', face => emitMotel(face, 'motel-reception'), {
    access: [[MOTEL.reception.x, 0, MOTEL.reception.z]],
  }),
  'procedural-motel-garage': worldPart('buildings', face => emitMotel(face, 'motel-garage'), {
    access: [[MOTEL.garageFront.x, 0, MOTEL.garageFront.z]],
  }),
  ...group(emitPortside, {
    buildings: ['portside-factory', 'portside-tank-farm'],
    'props/industrial': ['portside-container', 'portside-boxcar', 'portside-tank-wagon',
      'portside-crate', 'portside-pallet', 'portside-barrel', 'portside-cable-drum', 'portside-dumpster'],
    'props/street': ['portside-sign', 'portside-cone'],
  }),
  ...group(emitPrison, { buildings: ['prison-block', 'prison-gatehouse'] }),
  ...group((emit, part?: Parameters<typeof emitQuarry>[2]) => emitQuarry(emit, undefined, part), {
    buildings: ['quarry-site-office'], 'props/industrial': ['quarry-crusher', 'quarry-wheel-loader'],
    'props/street': ['quarry-sign'],
  }),
  ...group(emitVillage, {
    buildings: ['village-chapel', 'village-water-tower'],
    'props/garden': ['village-bench', 'village-garden-pavilion'],
    'props/street': ['village-notice-board', 'village-lamp', 'village-sign', 'village-flag'],
  }),
  ...group(emitWindFarm, {
    buildings: ['wind-switch-shed'], 'props/industrial': ['wind-transformer'], 'props/street': ['wind-farm-sign'],
  }),
  'procedural-workshop': boxParts('buildings', WORKSHOP_BOXES.filter(box => box.part !== 'paint'), {
    frontYaw: Math.PI, access: [[227, 0, 13]],
  }),
  'procedural-charter-counter': boxParts('props/marina', CHARTER_BOXES.filter(box => box.position.y > .18), {
    frontYaw: Math.PI, access: [[318.75, .058, -227.55]],
  }),
  'procedural-roadside-food-stand': boxParts('buildings', STAND.boxes.slice(1), {
    frontYaw: 0, access: [[232, .036, -90.6]],
  }),
  'procedural-food-truck-counter': boxParts('props/street', FOOD_TRUCK.boxes.slice(1, 5)),
  'procedural-cafe-patio': boxParts('props/garden', CAFE_PATIO.boxes.slice(1)),
};
