import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments } from 'three/webgpu';
import type { Scene } from 'three/webgpu';
import type { PhysicsPose } from '../core/index.ts';
import type { QualityTier } from '../quality/index.ts';

const CAPACITY = { high: 360, balanced: 240, low: 128 } as const;
const NEAR_CAPACITY = { high: 180, balanced: 120, low: 72 } as const;
const wrap = (value: number, period: number) => ((value % period) + period) % period;

/** One camera-local streak buffer, reused across showers and quality changes. */
export function createRainLayer(scene: Scene) {
  const positions = new Float32Array(CAPACITY.high * 6);
  const buffer = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', buffer);
  const material = new LineBasicMaterial({ color: '#b7d9e8', transparent: true, opacity: 0, depthWrite: false });
  const rain = new LineSegments(geometry, material);
  rain.visible = false;
  rain.frustumCulled = false;
  rain.renderOrder = 2;
  scene.add(rain);
  let seed = 0x073f02;
  const unit = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const seeds = Float32Array.from({ length: CAPACITY.high * 3 }, unit);
  let count = 0;
  let disposed = false;
  return {
    update(point: PhysicsPose['position'], seconds: number, strength: number, tier: QualityTier,
      heightAt?: (x:number,z:number)=>number) {
      if (disposed) return;
      const revised = heightAt !== undefined;
      const range = revised ? 34 : 52, height = revised ? 18 : 24;
      const target = strength > .01 ? Math.ceil((revised ? NEAR_CAPACITY : CAPACITY)[tier] * (.45 + strength * .55)) : 0;
      count = 0;
      if (!target) { rain.visible = false; geometry.setDrawRange(0, 0); return; }
      material.opacity = strength * (revised ? .47 : .62);
      for (let i = 0; i < target; i++) {
        const s = 3 * i;
        const x = point.x + wrap(seeds[s]! * range + seconds * 2.8 - point.x, range) - range / 2;
        const y = Math.max(0, point.y - 3) + wrap(seeds[s+1]! * height - seconds * 15, height);
        const z = point.z + wrap(seeds[s+2]! * range - seconds * 1.3 - point.z, range) - range / 2;
        const roof = heightAt?.(x,z) ?? 0;
        if (revised && y + 1.45 <= roof) continue;
        const v=6*count++;
        const clip=Math.max(0, (roof-y)/1.45);
        positions[v] = x - .24*clip; positions[v+1] = revised ? Math.max(y,roof) : y; positions[v+2] = z + .13*clip;
        positions[v+3] = x - .24; positions[v+4] = y + 1.45; positions[v+5] = z + .13;
      }
      rain.visible = count > 0;
      geometry.setDrawRange(0,count*2);
      if (!count) return;
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, count * 6);
      buffer.needsUpdate = true;
    },
    count: () => count,
    dispose() {
      if (disposed) return;
      disposed = true;
      count = 0;
      rain.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
