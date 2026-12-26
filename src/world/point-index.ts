import type { Bounds, Point } from './island.ts';

// Bound both the sparse-world envelope and membership payload. A map that
// exceeds either budget retains its existing X-band fallback.
const MAX_CELLS = 262_144;
const MAX_MEMBERSHIPS = 1_048_576;

export interface OrderedPointIndex {
  readonly cellSize: number;
  readonly minX: number;
  readonly minZ: number;
  readonly width: number;
  readonly height: number;
  /** Cell ranges in indices: [offsets[cell], offsets[cell + 1]). */
  readonly offsets: Uint32Array;
  /** Original feature indices, ascending within each cell. */
  readonly indices: Uint32Array;
  readonly eligibleFeatures: number;
  readonly occupiedCells: number;
}

/** Immutable authored-feature index; bounds are closed on both ends.
 * Count, prefix, then fill in original order. No polygon duplication or
 * per-cell array/object retention. The predicate must be pure. */
export function buildOrderedPointIndex<T extends { readonly range: Bounds }>(
  features: readonly T[], eligible: (feature: T) => boolean, cellSize: number,
): OrderedPointIndex | null {
  if (!Number.isFinite(cellSize) || cellSize <= 0 || features.length > 0xffffffff) return null;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  let eligibleFeatures = 0, memberships = 0;
  for (const feature of features) {
    if (!eligible(feature)) continue;
    const { min, max } = feature.range;
    const x0 = Math.floor(min.x / cellSize), x1 = Math.floor(max.x / cellSize);
    const z0 = Math.floor(min.z / cellSize), z1 = Math.floor(max.z / cellSize);
    if (!Number.isSafeInteger(x0) || !Number.isSafeInteger(x1)
      || !Number.isSafeInteger(z0) || !Number.isSafeInteger(z1)
      || min.x > max.x || min.z > max.z) return null;
    memberships += (x1 - x0 + 1) * (z1 - z0 + 1);
    if (memberships > MAX_MEMBERSHIPS) return null;
    minX = Math.min(minX, x0); minZ = Math.min(minZ, z0);
    maxX = Math.max(maxX, x1); maxZ = Math.max(maxZ, z1);
    eligibleFeatures++;
  }
  if (!eligibleFeatures) return null;
  const width = maxX - minX + 1, height = maxZ - minZ + 1;
  const cells = width * height;
  if (!Number.isSafeInteger(cells) || cells > MAX_CELLS) return null;
  const offsets = new Uint32Array(cells + 1);
  // First pass: count exactly how many memberships each cell needs.
  for (const feature of features) {
    if (!eligible(feature)) continue;
    const { min, max } = feature.range;
    const x0 = Math.floor(min.x / cellSize), x1 = Math.floor(max.x / cellSize);
    const z0 = Math.floor(min.z / cellSize), z1 = Math.floor(max.z / cellSize);
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++)
        offsets[(z - minZ) * width + x - minX + 1]!++;
  }
  let occupiedCells = 0;
  for (let cell = 0; cell < cells; cell++) {
    if (offsets[cell + 1]) occupiedCells++;
    offsets[cell + 1] = offsets[cell + 1]! + offsets[cell]!;
  }
  const indices = new Uint32Array(memberships);
  const cursor = offsets.slice(0, cells); // build-only; never retained by queries
  // Second pass: fill in original order, including equal-height features.
  for (let i = 0; i < features.length; i++) {
    const feature = features[i]!;
    if (!eligible(feature)) continue;
    const { min, max } = feature.range;
    const x0 = Math.floor(min.x / cellSize), x1 = Math.floor(max.x / cellSize);
    const z0 = Math.floor(min.z / cellSize), z1 = Math.floor(max.z / cellSize);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const cell = (z - minZ) * width + x - minX;
      indices[cursor[cell]!] = i;
      cursor[cell]!++;
    }
  }
  return { cellSize, minX, minZ, width, height, offsets, indices, eligibleFeatures, occupiedCells };
}

/** Numeric cell lookup; -1 selects the caller's existing fallback. */
export function pointIndexCell(index: OrderedPointIndex, point: Point): number {
  const x = Math.floor(point.x / index.cellSize) - index.minX;
  const z = Math.floor(point.z / index.cellSize) - index.minZ;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(z)
    || x < 0 || x >= index.width || z < 0 || z >= index.height) return -1;
  return z * index.width + x;
}
