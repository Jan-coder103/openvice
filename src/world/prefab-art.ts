import { BUILDING_STYLE_COUNT, buildingSolids, emitBuilding } from './building-art.ts';
import type { BuildingKind, Vertex } from './building-art.ts';
import { fixedPrefabArt } from './prefab-parts.ts';

export interface PrefabBox {
  readonly min: Vertex;
  readonly max: Vertex;
}

export type PrefabFace = (a: Vertex, b: Vertex, c: Vertex, color: string | Vertex, slot?: string) => void;

export interface PrefabArt {
  readonly category: string;
  readonly origin: Vertex;
  readonly frontYaw?: number;
  readonly access: readonly Vertex[];
  readonly collision: readonly PrefabBox[];
  readonly centered?: boolean;
  readonly collisionMode?: 'boxes' | 'mesh';
  readonly surface?: 'land' | 'water';
  readonly interior?: string;
  readonly anchor?: Vertex;
  readonly parameters?: {
    readonly kind: 'facade';
    readonly width: number;
    readonly depth: number;
    readonly styleCount: number;
  };
  emit(emit: PrefabFace): void;
}

function facade(kind: BuildingKind, width: number, depth: number) {
  return {
    category: 'buildings',
    origin: [0, 0, 0] as Vertex,
    frontYaw: Math.PI,
    parameters: { kind: 'facade' as const, width, depth, styleCount: BUILDING_STYLE_COUNT },
    access: [[0, 0, -depth / 2]] as readonly Vertex[],
    collision: buildingSolids(kind, 0).map(({left, right, front, back, height}): PrefabBox => ({
      min: [left * width, 0, front * depth], max: [right * width, height, back * depth],
    })),
    // The exported sample is one size/style. The game generator still supports varied footprints.
    emit(emit: PrefabFace) { emitBuilding(kind, width, depth, 0, emit); },
  };
}

export const prefabArt = {
  ...fixedPrefabArt,
  'procedural-house': facade('house', 10, 9),
  'procedural-shop': facade('shop', 12, 10),
  'procedural-fuel-station': facade('fuel-station', 16, 18),
  'procedural-supermarket': facade('supermarket', 23, 16),
  'procedural-marina-office': facade('marina', 12, 10),
} as const satisfies Readonly<Record<string, PrefabArt>>;
