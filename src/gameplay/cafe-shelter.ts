import type { WeatherSample } from './weather.ts';
import type { ResidentPose } from '../pedestrians/index.ts';
import type { MainScene } from '../rendering/index.ts';

export const CAFE_SEATS = [{ x: 247.38, z: -170.65 }, { x: 248.77, z: -170.65 }] as const;
export const CAFE_COVER = [{ x: 247.38, z: -167.54 }, { x: 248.77, z: -167.62 }] as const;
export const CAFE_SHELTER_INSPECTION_START = { x: 248.05, z: -164.3 };

export function createCafeShelter() {
  let progress = 0, headingIn = false, prev: number | undefined;
  return {
    busy: () => headingIn || progress > 0,
    step(seconds: number, weather: WeatherSample, available: boolean) {
      const dt = prev === undefined ? 0 : Math.max(0, Math.min(.25, seconds - prev));
      prev = seconds;
      if (weather.phase !== 'shower') headingIn = false;
      else if (available && weather.precipitation >= .17) headingIn = true;
      progress = Math.max(0, Math.min(1, progress + dt * (headingIn ? 1 / 1.18 : -1 / 2.35)));
      const phase = progress === 0 && !headingIn ? 'seated' : progress >= 1 ? 'sheltered' : headingIn ? 'running-in' : 'walking-out';
      const poses: ResidentPose[] = CAFE_SEATS.map((seat, i) => {
        const cover = CAFE_COVER[i]!;
        const x = seat.x + (cover.x - seat.x) * progress;
        const z = seat.z + (cover.z - seat.z) * progress;
        return { x, z, footY: .06, yaw: phase === 'running-in' ? 0 : Math.PI, seconds,
          motion: phase === 'running-in' ? 'run' : phase === 'walking-out' ? 'walk' : 'idle',
          ...(phase === 'seated' ? { shopPose: 'sit', retailDrink: true } as const : {}) };
      });
      return { phase, poses };
    },
  };
}

export function mountCafeGuests(scene: Pick<MainScene, 'addResident'>) {
  const guests = CAFE_SEATS.map((_, i) => scene.addResident('cafe-patio:guest-' + i));
  return {
    draw(poses: readonly ResidentPose[]) { guests.forEach((guest, i) => guest.move(poses[i]!)); },
    dispose() { for (const guest of guests) guest.dispose(); },
  };
}
