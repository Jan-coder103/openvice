import { Color, Vector2 } from 'three/webgpu';
import type { Node, Scene } from 'three/webgpu';
import { dot, fog, mix, positionWorld, smoothstep, uniform, vec4 } from 'three/tsl';
import type { AtmosphereSample } from '../gameplay/weather.ts';
import type { QualityTier } from '../quality/index.ts';

const tierDensity = { high: .84, balanced: .73, low: .58 } as const;
const tierFar = { high: 30, balanced: 32, low: 38 } as const;
export const ATMOSPHERE_CLEAR_RADIUS = 12;

/** A single stable node shared by terrain and actors; no fog mesh or render pass. */
export function createAtmosphereLayer(scene: Scene) {
  const center = uniform(new Vector2());
  const tint = uniform(new Color());
  const density = uniform(0), farSquared = uniform(tierFar.high ** 2), flash = uniform(0);
  const delta = positionWorld.xz.sub(center);
  const horizon = smoothstep(ATMOSPHERE_CLEAR_RADIUS ** 2, farSquared, dot(delta, delta));
  const amount = mix(horizon.mul(density), 1, flash);
  const sceneFog = fog(tint, amount);
  scene.fogNode = sceneFog;
  const day = new Color('#bcccd1'), night = new Color('#586879'), flashTint = new Color('#e7f2ff');
  let activeFog = 0, activeFlash = 0, far: number = tierFar.high;
  return {
    /** Custom terrain outputs bypass the renderer's default scene fog hook. */
    shade(output: Node<'vec4'>) {
      return vec4(mix(output.rgb, tint, amount), output.a);
    },
    update(sample: AtmosphereSample, focus: { x: number; z: number }, tier: QualityTier, nightFactor: number, reducedMotion: boolean) {
      activeFog = sample.fog * tierDensity[tier];
      activeFlash = reducedMotion ? 0 : sample.lightning * (.15 - .055 * nightFactor);
      far = tierFar[tier];
      center.value.set(focus.x, focus.z);
      tint.value.copy(day).lerp(night, nightFactor).lerp(flashTint, activeFlash * 3.4);
      density.value = activeFog;
      farSquared.value = far * far;
      flash.value = activeFlash;
    },
    snapshot: () => ({ fog: activeFog, flash: activeFlash, clearRadius: ATMOSPHERE_CLEAR_RADIUS, far }),
    dispose() {
      if (scene.fogNode === sceneFog) scene.fogNode = null;
    },
  };
}
