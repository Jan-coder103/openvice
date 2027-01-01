import { BOAT_TUNING, JET_SKI_TUNING } from './boating.ts';
import type { BoatingTuning } from './boating.ts';
import { WHEEL_PROFILES } from './wheel-physics.ts';
import type { WheelProfile } from './wheel-physics.ts';

/** F149: the one vehicle definition table both runtimes consume.
 *
 * Every catalog vehicle (vehicles/land|water|air) has exactly one entry;
 * original-world ids (minivan, sport-bike, fishing-boat, ...) and the
 * editor's legacy aliases (legacy:minivan, legacy:pickup) resolve to the
 * same entry, so original and custom maps can never tune a kind apart.
 * The taxi is the one original-only entry: it shares the minivan model
 * but keeps its own profile/mass identity.
 *
 * Values the original world already pinned (mass, wheel profile, boat and
 * jet-ski tuning) are copied unchanged; new kinds are plausible from
 * mass/role and provisional pending owner feel. `fuelTankLitres` is
 * metadata for refuel pricing/display: consumption stays the shared
 * fraction-per-metre policy in gameplay/fuel.ts. 0 means no fuel at all
 * (bicycle), never an empty tank.
 */
export type VehicleKind = 'car' | 'motorcycle' | 'bicycle' | 'boat'
  | 'jet-ski' | 'helicopter' | 'plane';
export type VehicleMediumName = 'land' | 'water' | 'air';

export interface VehicleSeatOffset {
  /** Left-seat offset from the centre, metres (negative = left). */
  readonly side: number;
  /** Seat centre along the body, metres ahead of the centre. */
  readonly forward: number;
  /** Seated root height above the art datum, metres. */
  readonly footY: number;
  /** Open saddle (bike/bicycle/scooter/jet ski), not an enclosed cabin. */
  readonly riding?: true;
}

export interface VehicleKindDefinition {
  /** Canonical id: the original-world id where one exists. */
  readonly id: string;
  /** Catalog asset id, or null for the original-only taxi. */
  readonly catalogId: string | null;
  /** Every other id that must resolve here (legacy aliases included). */
  readonly aliases: readonly string[];
  readonly kind: VehicleKind;
  readonly medium: VehicleMediumName;
  readonly massKg: number;
  /** Wheel-physics values for land kinds, null on water/air. */
  readonly wheelProfile: WheelProfile | null;
  readonly twoWheel: boolean;
  readonly tuning: { readonly wheelbase: number; readonly track: number };
  readonly seat: VehicleSeatOffset;
  /** Boarding reach from the centre, metres. */
  readonly enterRadius: number;
  /** Engine/craft audio profile id; null = silent (bicycle). New ids fall
   * back to the minivan voice until their profile lands (follow-up). */
  readonly engineId: string | null;
  readonly fuelTankLitres: number;
  readonly damageable: boolean;
  /** Water kinds only: shared boating tuning. */
  readonly boating: BoatingTuning | null;
  /** False only for the plane: runway/aircraft work is issue #205. */
  readonly available: boolean;
  readonly unavailableReason?: string;
}

type Entry = Omit<VehicleKindDefinition, 'aliases' | 'twoWheel' | 'boating'
  | 'available' | 'unavailableReason' | 'wheelProfile'>
  & Partial<Pick<VehicleKindDefinition, 'aliases' | 'twoWheel' | 'boating'
  | 'available' | 'unavailableReason'>>
  & { readonly wheelProfileId?: string };

const entry = (e: Entry): VehicleKindDefinition => Object.freeze({
  aliases: [], twoWheel: false, boating: null, available: true, ...e,
  wheelProfile: e.wheelProfileId ? WHEEL_PROFILES[e.wheelProfileId]! : null,
});

/** Rescue ship: heavy hull, slow rudder; no original drivable precedent. */
const RESCUE_SHIP_TUNING: BoatingTuning = Object.freeze({ massKg: 45000,
  thrustN: 60000, reverseN: 30000, drag: .02, quadraticDrag: .0015,
  lateralDrag: .3, rudder: .1, yawDrag: 1.2, topSpeed: 10, reverseSpeed: 3,
  steerResponse: 2 });

export const VEHICLE_KIND_DEFINITIONS: readonly VehicleKindDefinition[] = Object.freeze([
  // Land — original kinds first, masses/profiles as the original pinned them.
  entry({ id: 'minivan', catalogId: 'family-minivan-924de0', aliases: ['legacy:minivan'],
    kind: 'car', medium: 'land', massKg: 1750, wheelProfileId: 'minivan',
    tuning: { wheelbase: 2.9, track: 1.7 }, seat: { side: -.37, forward: .55, footY: .26 },
    enterRadius: 3.4, engineId: 'minivan', fuelTankLitres: 60, damageable: true }),
  entry({ id: 'taxi', catalogId: null, kind: 'car', medium: 'land', massKg: 1750,
    wheelProfileId: 'taxi', tuning: { wheelbase: 2.9, track: 1.7 },
    seat: { side: -.37, forward: .55, footY: .26 }, enterRadius: 3.4,
    engineId: 'taxi', fuelTankLitres: 60, damageable: true }),
  entry({ id: 'pickup', catalogId: 'suburban-pickup-truck-d15ea2', aliases: ['legacy:pickup'],
    kind: 'car', medium: 'land', massKg: 1950, wheelProfileId: 'pickup',
    tuning: { wheelbase: 3.25, track: 1.7 }, seat: { side: -.34, forward: .08, footY: .3 },
    enterRadius: 3.4, engineId: 'pickup', fuelTankLitres: 80, damageable: true }),
  entry({ id: 'delivery-van', catalogId: 'boxy-delivery-van-a3ceae', kind: 'car',
    medium: 'land', massKg: 2350, wheelProfileId: 'delivery-van',
    tuning: { wheelbase: 3.48, track: 1.65 }, seat: { side: -.38, forward: 1.3, footY: .5 },
    enterRadius: 3.6, engineId: 'delivery-van', fuelTankLitres: 70, damageable: true }),
  entry({ id: 'ambulance', catalogId: 'ambulance-van-29919a', kind: 'car', medium: 'land',
    massKg: 2650, wheelProfileId: 'ambulance', tuning: { wheelbase: 3.48, track: 1.75 },
    seat: { side: -.4, forward: 1.3, footY: .55 }, enterRadius: 3.6,
    engineId: 'ambulance', fuelTankLitres: 70, damageable: true }),
  entry({ id: 'police-cruiser', catalogId: 'police-cruiser-a2d25e', kind: 'car',
    medium: 'land', massKg: 1750, wheelProfileId: 'police-cruiser',
    tuning: { wheelbase: 2.8, track: 1.6 }, seat: { side: -.38, forward: .2, footY: .28 },
    enterRadius: 3.4, engineId: 'police-cruiser', fuelTankLitres: 65, damageable: true }),
  entry({ id: 'sport-bike', catalogId: 'codex-sport-motorbike', kind: 'motorcycle',
    medium: 'land', massKg: 260, wheelProfileId: 'sport-bike', twoWheel: true,
    tuning: { wheelbase: 1.45, track: 0 }, seat: { side: 0, forward: -.1, footY: .55, riding: true },
    enterRadius: 2.2, engineId: 'sport-bike', fuelTankLitres: 17, damageable: true }),
  // Land — catalog kinds with no original drivable precedent.
  entry({ id: 'compact-sedan', catalogId: 'codex-compact-sedan', kind: 'car', medium: 'land',
    massKg: 1350, wheelProfileId: 'compact-sedan', tuning: { wheelbase: 2.55, track: 1.55 },
    seat: { side: -.36, forward: .15, footY: .26 }, enterRadius: 3.2,
    engineId: 'compact-sedan', fuelTankLitres: 45, damageable: true }),
  entry({ id: 'sports-coupe', catalogId: 'codex-sports-coupe', kind: 'car', medium: 'land',
    massKg: 1450, wheelProfileId: 'sports-coupe', tuning: { wheelbase: 2.65, track: 1.65 },
    seat: { side: -.37, forward: -.05, footY: .24 }, enterRadius: 3.2,
    engineId: 'sports-coupe', fuelTankLitres: 55, damageable: true }),
  entry({ id: 'supercar', catalogId: 'codex-supercar', kind: 'car', medium: 'land',
    massKg: 1400, wheelProfileId: 'supercar', tuning: { wheelbase: 2.7, track: 1.75 },
    seat: { side: -.38, forward: -.15, footY: .2 }, enterRadius: 3.2,
    engineId: 'supercar', fuelTankLitres: 70, damageable: true }),
  entry({ id: 'food-truck', catalogId: 'food-truck-3c4e0e', kind: 'car', medium: 'land',
    massKg: 4500, wheelProfileId: 'food-truck', tuning: { wheelbase: 3.8, track: 2.2 },
    seat: { side: -.55, forward: 1.9, footY: .6 }, enterRadius: 4,
    engineId: 'food-truck', fuelTankLitres: 90, damageable: true }),
  entry({ id: 'garbage-truck', catalogId: 'garbage-truck-a7ffbf', kind: 'car', medium: 'land',
    massKg: 14000, wheelProfileId: 'garbage-truck', tuning: { wheelbase: 4.6, track: 2.1 },
    seat: { side: -.48, forward: 2.39, footY: .72 }, enterRadius: 4.2,
    engineId: 'garbage-truck', fuelTankLitres: 150, damageable: true }),
  entry({ id: 'city-bus', catalogId: 'city-bus-49fd97', kind: 'car', medium: 'land',
    massKg: 11000, wheelProfileId: 'city-bus', tuning: { wheelbase: 6.4, track: 2.1 },
    seat: { side: -.45, forward: 3.82, footY: .78 }, enterRadius: 4.6,
    engineId: 'city-bus', fuelTankLitres: 200, damageable: true }),
  entry({ id: 'cargo-forklift', catalogId: 'cargo-forklift-91f591', kind: 'car',
    medium: 'land', massKg: 3500, wheelProfileId: 'cargo-forklift',
    tuning: { wheelbase: 1.7, track: 1 }, seat: { side: 0, forward: -.3, footY: .65 },
    enterRadius: 2.4, engineId: 'cargo-forklift', fuelTankLitres: 40, damageable: true }),
  entry({ id: 'motor-scooter', catalogId: 'codex-motor-scooter', kind: 'motorcycle',
    medium: 'land', massKg: 130, wheelProfileId: 'motor-scooter', twoWheel: true,
    tuning: { wheelbase: 1.25, track: 0 },
    seat: { side: 0, forward: -.15, footY: .5, riding: true }, enterRadius: 2,
    engineId: 'motor-scooter', fuelTankLitres: 7, damageable: true }),
  entry({ id: 'bicycle', catalogId: 'city-bicycle-5b67d1', kind: 'bicycle', medium: 'land',
    massKg: 90, wheelProfileId: 'bicycle', twoWheel: true,
    tuning: { wheelbase: 1.05, track: 0 },
    seat: { side: 0, forward: -.21, footY: .52, riding: true }, enterRadius: 1.8,
    engineId: null, fuelTankLitres: 0, damageable: true }),
  // Water.
  entry({ id: 'fishing-boat', catalogId: 'small-fishing-boat-4ac0e3', kind: 'boat',
    medium: 'water', massKg: 1100, tuning: { wheelbase: 0, track: 0 },
    seat: { side: 0, forward: .4, footY: .92 }, enterRadius: 3.4,
    engineId: 'boat', fuelTankLitres: 60, damageable: true, boating: BOAT_TUNING }),
  entry({ id: 'jet-ski', catalogId: 'codex-jet-ski', kind: 'jet-ski', medium: 'water',
    massKg: 320, tuning: { wheelbase: 0, track: 0 },
    seat: { side: 0, forward: -.2, footY: .72, riding: true }, enterRadius: 2.4,
    engineId: 'jet-ski', fuelTankLitres: 30, damageable: true, boating: JET_SKI_TUNING }),
  entry({ id: 'rescue-ship', catalogId: 'procedural-coast-guard-rescue-ship', kind: 'boat',
    medium: 'water', massKg: 45000, tuning: { wheelbase: 0, track: 0 },
    seat: { side: 0, forward: 4.5, footY: 3.2 }, enterRadius: 7,
    engineId: 'boat', fuelTankLitres: 2000, damageable: true, boating: RESCUE_SHIP_TUNING }),
  // Air. The plane stays explicitly unavailable until issue #205.
  entry({ id: 'helicopter', catalogId: 'helicopter-9d1986', kind: 'helicopter',
    medium: 'air', massKg: 2200, tuning: { wheelbase: 0, track: 0 },
    seat: { side: -.45, forward: 1.2, footY: .8 }, enterRadius: 4.6,
    engineId: 'helicopter', fuelTankLitres: 400, damageable: true }),
  entry({ id: 'light-plane', catalogId: 'single-engine-light-aircraft-24478f',
    kind: 'plane', medium: 'air', massKg: 1100, tuning: { wheelbase: 0, track: 0 },
    seat: { side: -.35, forward: .6, footY: .7 }, enterRadius: 4.6,
    engineId: 'plane', fuelTankLitres: 200, damageable: true,
    available: false, unavailableReason: 'Aircraft/runway support is issue #205.' }),
]);

const byAnyId = new Map<string, VehicleKindDefinition>();
for (const definition of VEHICLE_KIND_DEFINITIONS) {
  for (const id of [definition.id, definition.catalogId, ...definition.aliases]) {
    if (id === null) continue;
    if (byAnyId.has(id)) throw new Error(`Duplicate vehicle definition id: ${id}`);
    byAnyId.set(id, definition);
  }
}

/** Resolve a catalog id, legacy alias or original-world id; undefined if
 * the id is not a vehicle kind at all. */
export function vehicleDefinitionFor(id: string): VehicleKindDefinition | undefined {
  return byAnyId.get(id);
}

/** Every catalog vehicle asset id that must have a definition. */
export const CATALOG_VEHICLE_IDS: readonly string[] = Object.freeze(
  VEHICLE_KIND_DEFINITIONS.flatMap(d => d.catalogId === null ? [] : [d.catalogId]));
