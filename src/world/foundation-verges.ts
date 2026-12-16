import type { Point } from './island.ts';
import type { Vertex } from './building-art.ts';

export const FOUNDATION_GRASS = 16;
export const FOUNDATION_DIRT = 18;

const point = (x: number, z: number): Point => ({ x, z });
const lerp = (a: Point, b: Point, t: number) => point(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z;
const sub = (a: Point, b: Point) => point(a.x - b.x, a.z - b.z);
const moved = (p: Point, n: Point, d: number) => point(p.x + n.x * d, p.z + n.z * d);
function random(seed: number) {
  let n = Math.imul(seed ^ 0x5034b551, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 0x100000000;
}

export type FoundationStrip = {
  polygon: readonly Point[];
  weight(at: Point): number;
  tuft?: { point: Point; seed: number };
};

/** Narrow irregular soil bands with matching corner mitres; no placement state. */
export function foundationStrips(corners: readonly Point[], seed: number): FoundationStrip[] {
  const shape = corners.filter((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return Math.hypot(a.x - b.x, a.z - b.z) > .001;
  });
  const direction = Math.sign(shape.reduce((sum, a, i) => {
    const b = shape[(i + 1) % shape.length]!;
    return sum + a.x * b.z - a.z * b.x;
  }, 0));
  if (shape.length < 3 || !direction) return [];
  const normals = shape.map((a, i) => {
    const d = sub(shape[(i + 1) % shape.length]!, a);
    const length = Math.hypot(d.x, d.z);
    return point(direction * d.z / length, -direction * d.x / length);
  });
  const cornersOut = normals.map((n, i) => {
    const m = normals[(i + normals.length - 1) % normals.length]!;
    const scale = 1 / Math.max(.60, 1 + dot(n, m));
    return point((n.x + m.x) * scale, (n.z + m.z) * scale);
  });
  const widths = shape.map((_, i) => .48 + random(seed + i * 19) * .32);
  const strips: FoundationStrip[] = [];
  for (const [edge, a] of shape.entries()) {
    const next = (edge + 1) % shape.length, b = shape[next]!, normal = normals[edge]!;
    const delta = sub(b, a), length = Math.hypot(delta.x, delta.z);
    const count = Math.max(1, Math.ceil(length / 1.65));
    const falloff = (i: number) => i === 0 ? widths[edge]! : i === count ? widths[next]!
      : .36 + random(seed + edge * 487 + i * 51) * .55;
    const at = (i: number) => lerp(a, b, i / count);
    const outer = (i: number) => moved(at(i), i === 0 ? cornersOut[edge]! : i === count ? cornersOut[next]! : normal, falloff(i));
    for (let i = 0; i < count; i++) {
      const lo = at(i), hi = at(i + 1), w0 = falloff(i), w1 = falloff(i + 1);
      const variant = seed + edge * 1079 + i * 29;
      const tuft = count > 1 && random(variant) < .32
        ? { point: moved(lerp(lo, hi, .34 + .29 * random(variant + 1)), normal, .19 + .14 * random(variant + 2)), seed: variant }
        : undefined;
      strips.push({
        polygon: [lo, hi, outer(i + 1), outer(i)],
        weight(q) {
          const t = Math.max(0, Math.min(1, dot(sub(q, a), delta) / (length * length) * count - i));
          return Math.max(0, Math.min(1, 1 - dot(sub(q, a), normal) / (w0 + (w1 - w0) * t)));
        },
        ...(tuft ? { tuft } : {}),
      });
    }
  }
  return strips;
}

/** Five bent blades, double-sided by winding, packed into the owning tile. */
export function emitFoundationTuft(at: Point, y: number, seed: number,
  emit: (a: Vertex, b: Vertex, c: Vertex, light: boolean) => void): void {
  for (let i = 0; i < 5; i++) {
    const angle = random(seed + 12) * Math.PI * 2 + i * 2.399963;
    const x = Math.cos(angle), z = Math.sin(angle);
    const height = .13 + random(seed + i * 13 + 7) * .16;
    const a: Vertex = [at.x - z * .057, y, at.z + x * .057];
    const b: Vertex = [at.x + z * .057, y, at.z - x * .057];
    const tip: Vertex = [at.x + x * .19, y + height, at.z + z * .19];
    emit(a, b, tip, i === 1 || i === 4);
    emit(b, a, tip, i === 1 || i === 4);
  }
}
