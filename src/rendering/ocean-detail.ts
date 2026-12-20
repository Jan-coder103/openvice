import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three/webgpu';

const size = 128;
function hash(x: number, y: number, period: number): number {
  const wrap = (value: number) => ((value % period) + period) % period;
  let n = Math.imul(wrap(x) + 71, 0x45d9f3b) ^ Math.imul(wrap(y) + 359, 0x119de1f3);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, cells: number): number {
  x *= cells; y *= cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  let u = x - ix, v = y - iy;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = hash(ix, iy, cells) * (1 - u) + hash(ix + 1, iy, cells) * u;
  const b = hash(ix, iy + 1, cells) * (1 - u) + hash(ix + 1, iy + 1, cells) * u;
  return a * (1 - v) + b * v;
}

export function buildOceanDetail(): Uint8Array<ArrayBuffer> {
  const pixels = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5) / size, y = (j + .5) / size, k = (j * size + i) * 4;
    const a = noise(x, y, 7), b = noise(x, y, 17), c = noise(x, y, 36);
    // A warped isocontour gives thin overlapping foam strands instead of
    // an unbroken white ribbon or an extra particle system.
    const warp = noise(x + .049 * a, y + .071 * b, 13);
    const lace = Math.max(0, 1 - Math.abs(warp + .19 * c - .63) * 7);
    pixels[k] = Math.round((.65 * a + .35 * b) * 255);
    pixels[k + 1] = Math.round(lace * 255);
    pixels[k + 2] = Math.round((.62 * b + .38 * c) * 255);
    pixels[k + 3] = 255;
  }
  return pixels;
}

let pixels: ReturnType<typeof buildOceanDetail> | undefined;
export function createOceanDetail() {
  const map = new DataTexture(pixels ??= buildOceanDetail(), size, size, RGBAFormat);
  map.name = 'Ocean breakup and foam lace';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
