import { Vector3 } from 'three/webgpu';
import type { PerspectiveCamera } from 'three/webgpu';
import type { GroundBounds } from './shadow-plan.ts';

/** The main scene's camera is unparented. Cache only the exact pose, projection
 * and ground plane, never the frame number (zoom fitting may change each). */
export function createGroundViewBounds(camera: PerspectiveCamera, floorY: () => number) {
  const ray = new Vector3();
  const previousProjection = new Float64Array(16);
  let previousFloor = NaN, px = NaN, py = NaN, pz = NaN, qx = NaN, qy = NaN, qz = NaN, qw = NaN;
  let minX = 0, minZ = 0, maxX = 0, maxZ = 0, reads = 0, calculations = 0;
  function read(): GroundBounds {
    const floor = Math.min(0, floorY());
    const p = camera.position, q = camera.quaternion, elements = camera.projectionMatrix.elements;
    let matched = camera.parent === null && floor === previousFloor && p.x === px && p.y === py && p.z === pz
      && q.x === qx && q.y === qy && q.z === qz && q.w === qw;
    if (matched) for (let i = 0; i < 16; i++) if (elements[i] !== previousProjection[i]) { matched = false; break; }
    if (!matched) {
      camera.updateMatrixWorld();
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let x = -1; x <= 1; x += 2) for (let y = -1; y <= 1; y += 2) {
        ray.set(x, y, 0).unproject(camera).sub(p).normalize();
        if (ray.y >= 0) throw new Error('Ground view crosses the horizon.');
        const distance = (floor - p.y) / ray.y;
        const hitX = p.x + ray.x * distance, hitZ = p.z + ray.z * distance;
        x0 = Math.min(x0, hitX); z0 = Math.min(z0, hitZ);
        x1 = Math.max(x1, hitX); z1 = Math.max(z1, hitZ);
      }
      minX = x0; minZ = z0; maxX = x1; maxZ = z1;
      previousFloor = floor; px = p.x; py = p.y; pz = p.z;
      qx = q.x; qy = q.y; qz = q.z; qw = q.w;
      previousProjection.set(elements);
      calculations++;
    }
    reads++;
    // Callers may retain a sample during zoom fitting or mutate their copy.
    return { min: { x: minX, z: minZ }, max: { x: maxX, z: maxZ } };
  }
  return { read, snapshot: () => ({ reads, calculations, cacheHits: reads - calculations, rays: calculations * 4 }) };
}
