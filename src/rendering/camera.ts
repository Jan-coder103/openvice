/** R035/R044/R055: shared presentation heading, independent of engine handles. */
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Fixed-step smoothing keeps the same camera trajectory at every render cadence.
 * Cars face local +Z; camera yaw zero looks north (-Z). Reverse retains facing. */
export function createCameraHeading() {
  let previous = 0, current = 0, orbitOffset = 0;
  return {
    step(vehicleYaw: number | null, seconds: number, orbit = 0): void {
      if ((vehicleYaw !== null && !Number.isFinite(vehicleYaw)) || !Number.isFinite(seconds) || seconds <= 0
          || !Number.isFinite(orbit) || Math.abs(orbit) > 1) {
        throw new Error('Invalid camera heading step.');
      }
      previous = current;
      orbitOffset = wrap(orbitOffset + orbit * seconds * 1.8);
      const target = wrap(orbitOffset + (vehicleYaw === null ? 0 : vehicleYaw + Math.PI));
      const delta = wrap(target - current);
      current = Math.abs(delta) < 1e-6 ? target : wrap(current + delta * -Math.expm1(-6 * seconds));
    },
    getYaw(alpha = 1): number {
      if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) throw new Error('Invalid camera interpolation.');
      return wrap(previous + wrap(current - previous) * alpha);
    },
  };
}

/** Touch camera buttons turn the view itself: holding "right" looks right.
 * Positive orbit yaws the view left (the camera position orbits right, as
 * ArrowRight does), so the right button contributes -1. Both held cancel. */
export function cameraOrbitFromButtons(left: boolean, right: boolean): number {
  return Number(left) - Number(right);
}

/** Keyboard arrows and touch buttons share the heading's -1..1 orbit input. */
export function combineCameraOrbit(first: number, second: number): number {
  if (!Number.isFinite(first) || !Number.isFinite(second)) return 0;
  return Math.max(-1, Math.min(1, first + second));
}

export const CLOSE_CAMERA_ZOOM = 275;
const REFERENCE_ZOOM = 100;
const LENS = {
  desktop: { walk: 150, slow: 140, fast: 70 },
  touch: { walk: 160, slow: 125, fast: 95 },
} as const;

/** A slow manoeuvre stays close; 24 m/s (86 km/h) reaches the wide endpoint. */
export function drivingCameraZoom(speed: number, touch: boolean): number {
  const { slow, fast } = touch ? LENS.touch : LENS.desktop;
  const t = Math.max(0, Math.min(1, (speed - 3) / 21));
  return slow + (fast - slow) * t * t * (3 - 2 * t);
}

/** Fixed-step lens. Zoom changes projection only, not the tracking point or orbit. */
export function createCameraLens(touch: boolean, calibrated: boolean) {
  const walk = calibrated ? (touch ? LENS.touch : LENS.desktop).walk : REFERENCE_ZOOM;
  let previous: number = walk, zoom = previous, close = false;
  return {
    step(carSpeed: number | null, seated: boolean, held: boolean, dt: number) {
      close = held;
      const target = held ? CLOSE_CAMERA_ZOOM : !calibrated ? REFERENCE_ZOOM :
        carSpeed !== null ? drivingCameraZoom(carSpeed, touch) : seated ? REFERENCE_ZOOM : walk;
      previous = zoom;
      zoom = Math.abs(target - zoom) < .02 ? target : zoom + (target - zoom) * -Math.expm1(-(held ? 16 : 7) * dt);
    },
    isClose: () => close,
    getZoom: (alpha = 1) => previous + (zoom - previous) * alpha,
  };
}
