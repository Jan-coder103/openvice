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
