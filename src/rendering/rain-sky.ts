import { Color } from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { Fn, If, cameraPosition, mix, positionWorld, renderGroup, smoothstep, uniform } from 'three/tsl';
import { PHASE_SECONDS, sampleDayNight } from './day-night.ts';
import type { DayNightSample } from './day-night.ts';

type Rgb = readonly [number, number, number];

/** Linear reflected light, not an actual skybox or a second camera. */
export function rainSkyPalette(light: DayNightSample): { horizon: Rgb; zenith: Rgb; strength: number } {
  const warmth = (1 - light.nightFactor) * (1 - Math.max(0, light.direction.y)) ** 2;
  const night = light.nightFactor;
  const horizonChannel = (i: 0 | 1 | 2) => light.sky[i] * (.60 - .36 * night) + light.beam[i] * warmth * .30;
  const horizon: Rgb = [horizonChannel(0), horizonChannel(1), horizonChannel(2)];
  const zenith: Rgb = [light.sky[0] * (.24 - .13 * night), light.sky[1] * (.42 - .23 * night),
    light.sky[2] * (.64 - .30 * night)];
  return { horizon, zenith, strength: .17 - .108 * night };
}

export function createRainSky() {
  const horizon = uniform(new Color()).setGroup(renderGroup);
  const zenith = uniform(new Color()).setGroup(renderGroup);
  const strength = uniform(.17).setGroup(renderGroup);
  const clarity = uniform(1).setGroup(renderGroup);
  const setLight = (light: DayNightSample) => {
    const palette = rainSkyPalette(light);
    horizon.value.setRGB(...palette.horizon);
    zenith.value.setRGB(...palette.zenith);
    strength.value = palette.strength;
  };
  setLight(sampleDayNight(PHASE_SECONDS));

  const reflection = (wet: Node<'float'>, elevation: Node<'float'>) => {
    const up = elevation.clamp(0, 1);
    const grazing = up.oneMinus().mul(.48).add(.76);
    return mix(horizon, zenith, smoothstep(.06, .94, up)).mul(wet).mul(strength).mul(grazing).mul(clarity);
  };
  return {
    reflection,
    shade(color: Node<'vec3'>, wet: Node<'float'>) {
      return Fn(() => {
        const result = color.toVar();
        If(wet.greaterThan(0), () => {
          const elevation = cameraPosition.sub(positionWorld).normalize().y;
          result.addAssign(reflection(wet, elevation));
        });
        return result;
      })();
    },
    setLight,
    setFog(fog: number) { clarity.value = 1 - .55 * Math.max(0, Math.min(1, fog)); },
  };
}

export type RainSky = ReturnType<typeof createRainSky>;
