import { Color } from 'three/webgpu';
import type { BufferGeometry } from 'three/webgpu';

const bodyColors: Readonly<Record<string, readonly [number, number, number]>> = {
  'family-minivan-924de0': [.5711, .3916, .2016],
  'suburban-pickup-truck-d15ea2': [.0467, .147, .2874],
  'boxy-delivery-van-a3ceae': [1, 1, 1],
  'small-fishing-boat-4ac0e3': [.38133, .47353, .67244],
};

/** Source GLBs assign a distinct vertex color to painted body panels. Copy
 * only the repainted vehicle's geometry so glass, tyres and other cars stay intact. */
export function paintVehicleGeometry(source: BufferGeometry, model: string, value: string): BufferGeometry | undefined {
  const match = bodyColors[model];
  if (!match || !source.getAttribute('color')) return;
  const geometry = source.clone();
  const colors = geometry.getAttribute('color');
  const paint = new Color(value);
  let changed = false;
  for (let n = 0; n < colors.count; n++) {
    if (Math.abs(colors.getX(n) - match[0]) > .001 ||
        Math.abs(colors.getY(n) - match[1]) > .001 ||
        Math.abs(colors.getZ(n) - match[2]) > .001) continue;
    colors.setXYZ(n, paint.r, paint.g, paint.b);
    changed = true;
  }
  if (changed) return geometry;
  geometry.dispose();
  return undefined;
}
