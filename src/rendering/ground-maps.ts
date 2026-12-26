import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three/webgpu';

/** World-space periods preserve the existing five cell sizes exactly. */
export const GROUND_MAPS = {
  coarse: { size: 256, period: 240, cells: [32, 15, 10], seeds: [11, 3, 23] },
  fine: { size: 512, period: 48.3, cells: [42, 115], seeds: [37, 51] },
} as const;
export type GroundMapKind = keyof typeof GROUND_MAPS;
export type GroundVariant = 'original' | 'maps' | 'optimized';
export const DEFAULT_GROUND_VARIANT: GroundVariant = 'maps';
export const parseGroundVariant = (value: string | null): GroundVariant =>
  value === 'original' || value === 'maps' || value === 'optimized' ? value : DEFAULT_GROUND_VARIANT;

const wrap = (n: number, period: number) => ((n % period) + period) % period;
const ease = (n: number) => n * n * (3 - 2 * n);
function hash(x: number, z: number, seed: number) {
  let bits = Math.imul(x + 13, 374761393) ^ Math.imul(z + 23, 668265263) ^ seed;
  bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
}

/** Periodic value noise; UVs may be negative or outside the first tile. */
export function wrappedGroundNoise(u: number, v: number, cells: number, seed: number) {
  const x = u * cells, z = v * cells;
  const i = Math.floor(x), j = Math.floor(z);
  const fx = ease(x - i), fz = ease(z - j);
  const at = (col: number, row: number) => hash(wrap(col, cells), wrap(row, cells), seed);
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz)
    + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz;
}

export function buildGroundPixels(kind: GroundMapKind): Uint8Array {
  const { size, cells, seeds } = GROUND_MAPS[kind];
  const data = new Uint8Array(size ** 2 * 4).fill(128);
  for (let c = 0; c < cells.length; c++) {
    const count = cells[c]!, seed = seeds[c]!;
    const lattice = Float32Array.from({ length: count ** 2 }, (_, index) => hash(index % count, Math.floor(index / count), seed));
    const coords = Array.from({ length: size }, (_, i) => {
      const p = (i + .5) / size * count, n = Math.floor(p);
      return { n, next: (n + 1) % count, f: ease(p - n) };
    });
    for (let y = 0; y < size; y++) {
      const z = coords[y]!;
      for (let x = 0; x < size; x++) {
        const u = coords[x]!;
        const top = lattice[z.n * count + u.n]! * (1 - u.f) + lattice[z.n * count + u.next]! * u.f;
        const bottom = lattice[z.next * count + u.n]! * (1 - u.f) + lattice[z.next * count + u.next]! * u.f;
        data[(y * size + x) * 4 + c] = Math.round(255 * (top * (1 - z.f) + bottom * z.f));
      }
    }
  }
  return data;
}

// Cache bounded CPU bytes once per page; each owning scene gets/disposes its GPU texture.
const cached = new Map<GroundMapKind, Uint8Array>();
export function createGroundMap(kind: GroundMapKind) {
  let bytes = cached.get(kind);
  if (!bytes) { bytes = buildGroundPixels(kind); cached.set(kind, bytes); }
  const { size } = GROUND_MAPS[kind];
  const map = new DataTexture(bytes, size, size, RGBAFormat);
  map.name = `OpenVice ground ${kind}`;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
