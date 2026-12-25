/** D-071: provisional sun shadow tuning. Visual only; distances in metres. */
export const SHADOW_PLAN = Object.freeze({
  mapWidth: 2048,
  mapHeight: 1024,
  /** Metres per texel while the view fits the map; a wider view enlarges texels instead of clipping. */
  texel: 0.035,
  /** Ground distance covered by shadows of casters that stand outside the view. */
  reach: 26,
  /** Tallest surface that receives shadows. */
  receiverHeight: 8,
  /** Shadow camera distance ahead of its depth range. */
  distance: 120,
  /** Metres kept around the window and its depth range. */
  padding: 1,
  /** Receiver lookup lift. Terrain has no normal attribute, so it replaces a normal bias. */
  lift: 0.08,
  /** Constant depth bias toward the sun, in shadow depth units. */
  bias: -0.0002,
  /** Lowest sun elevation that keeps casters and shadows inside a local window. */
  minElevationDegrees: 10,
});

/** F018 grade, mixed per triangle into linear vertex color: cool fill plus warm direct sun. */
export const SUN_FILL: readonly [number, number, number] = [0.72, 0.74, 0.78];
export const SUN_DIRECT: readonly [number, number, number] = [1.36, 0.89, 0.34];
/** Below-grade water keeps a weaker grade so shorelines and channels stay readable. */
export const WATER_GRADE = 0.35;
/** Per-vertex sun exposure from 0 to 1; values from 2 to 3 mark the weaker water grade. */
export const SUN_ATTRIBUTE = 'sunFacing';

export interface SunVector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface GroundBounds {
  readonly min: { readonly x: number; readonly z: number };
  readonly max: { readonly x: number; readonly z: number };
}

export interface SunBake {
  readonly colors: Float32Array;
  /** One packed exposure per vertex, in the order of the position attribute. */
  readonly facing: Float32Array;
}

/** Grade immutable world triangles once per tile and report each one's sun exposure. */
export function bakeSun(positions: Float32Array, colors: Float32Array, sun: SunVector): SunBake {
  if (positions.length !== colors.length || positions.length % 9 !== 0) throw new Error('Invalid sun bake geometry.');
  const shaded = colors.slice();
  const facing = new Float32Array(positions.length / 3);
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i + 3]! - positions[i]!, ay = positions[i + 4]! - positions[i + 1]!,
      az = positions[i + 5]! - positions[i + 2]!;
    const bx = positions[i + 6]! - positions[i]!, by = positions[i + 7]! - positions[i + 1]!,
      bz = positions[i + 8]! - positions[i + 2]!;
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    const length = Math.hypot(x, y, z);
    if (length === 0) continue;
    const exposure = Math.max(0, Math.min(1, (x * sun.x + y * sun.y + z * sun.z) / length));
    // Cool indirect fill and warm direct sun work in linear color space. A
    // weaker grade on below-grade water keeps shoreline and channel readable.
    const water = positions[i + 1]! < 0 && positions[i + 4]! < 0 && positions[i + 7]! < 0;
    const blend = water ? WATER_GRADE : 1;
    const red = 1 + blend * (SUN_FILL[0] + SUN_DIRECT[0] * exposure - 1);
    const green = 1 + blend * (SUN_FILL[1] + SUN_DIRECT[1] * exposure - 1);
    const blue = 1 + blend * (SUN_FILL[2] + SUN_DIRECT[2] * exposure - 1);
    for (let j = i; j < i + 9; j += 3) {
      shaded[j] = shaded[j]! * red;
      shaded[j + 1] = shaded[j + 1]! * green;
      shaded[j + 2] = shaded[j + 2]! * blue;
      facing[j / 3] = exposure + (water ? 2 : 0);
    }
  }
  return { colors: shaded, facing };
}

/** Remove the baked direct sun where the shadow map hides it; an unlit surface needs no light model. */
export function sunShadowFactor(packed: number, visibility: number, channel: number): number {
  if (channel < 0 || channel > 2 || !Number.isFinite(visibility)) throw new Error('Invalid shadow factor request.');
  const water = packed >= 1.5;
  const exposure = water ? packed - 2 : packed;
  const blend = water ? WATER_GRADE : 1;
  const graded = (direct: number): number => direct * blend + 1 - blend;
  return graded(SUN_FILL[channel]! + SUN_DIRECT[channel]! * exposure * visibility)
    / graded(SUN_FILL[channel]! + SUN_DIRECT[channel]! * exposure);
}

export interface ShadowWindow {
  /** Light target; the shadow camera stands on the sun side of it. */
  readonly target: SunVector;
  /** Window extents in metres, measured from the shadow camera as the engine does. */
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
  readonly near: number;
  readonly far: number;
  /** Ground footprint of one texel across and along the sun direction. */
  readonly texelWidth: number;
  readonly texelHeight: number;
}

/** Unit horizontal direction toward the sun, or null below the supported elevation. */
function sunBasis(sun: SunVector, minElevationDegrees: number): { readonly x: number; readonly y: number; readonly z: number;
  readonly towardX: number; readonly towardZ: number; readonly flat: number } | null {
  const length = Math.hypot(sun.x, sun.y, sun.z);
  if (![sun.x, sun.y, sun.z].every(Number.isFinite) || length === 0) return null;
  const x = sun.x / length, y = sun.y / length, z = sun.z / length;
  const flat = Math.hypot(x, z);
  // A grazing sun would throw every shadow across the whole island.
  if (flat === 0 || y <= 0 || y / flat < Math.tan(minElevationDegrees * Math.PI / 180)) return null;
  return { x, y, z, towardX: x / flat, towardZ: z / flat, flat };
}

/**
 * Fit the sun's orthographic window to the visible ground. The sun is fixed, so a
 * caster and the ground it shades share one place in the sun's view; only the
 * depth range must reach casters that stand outside the view. Basis vectors match
 * the engine's camera lookAt, and the centre snaps to whole texels of a fixed
 * size so shadow edges do not crawl while the window follows the player.
 */
export function planShadowWindow(view: GroundBounds, sun: SunVector, plan = SHADOW_PLAN): ShadowWindow {
  if (![view.min.x, view.min.z, view.max.x, view.max.z, plan.texel, plan.reach, plan.receiverHeight,
    plan.distance, plan.padding].every(Number.isFinite) || plan.texel <= 0 || plan.reach < 0 || plan.receiverHeight < 0
    || plan.distance <= 0 || plan.padding < 0 || !Number.isSafeInteger(plan.mapWidth) || plan.mapWidth < 2
    || !Number.isSafeInteger(plan.mapHeight) || plan.mapHeight < 2 || view.min.x >= view.max.x || view.min.z >= view.max.z) {
    throw new Error('Invalid shadow window request.');
  }
  const basis = sunBasis(sun, plan.minElevationDegrees);
  if (!basis) throw new Error('Sun is too low for a local shadow window.');
  const { x, y, z, towardX, towardZ, flat } = basis;
  // Sun camera axes: X across the sun direction, Y along it and up, Z toward the sun.
  const coordinates = (px: number, py: number, pz: number): readonly [number, number, number] => [
    px * towardZ - pz * towardX,
    flat * py - y * (px * towardX + pz * towardZ),
    px * x + py * y + pz * z,
  ];
  let low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  const include = (px: number, py: number, pz: number): void => {
    const point = coordinates(px, py, pz);
    low = low.map((value, axis) => Math.min(value, point[axis]!));
    high = high.map((value, axis) => Math.max(value, point[axis]!));
  };
  const corners: readonly [number, number][] = [[view.min.x, view.min.z], [view.min.x, view.max.z],
    [view.max.x, view.min.z], [view.max.x, view.max.z]];
  // Receivers: visible ground up to the tallest shaded surface,
  // including below-grade water and the F123 quarry pit floor.
  const pitVisible = view.max.x > 833 && view.min.x < 952
    && view.max.z > -77 && view.min.z < 14;
  for (const [cx, cz] of corners)
    for (const cy of [pitVisible ? -8.5 : -1, plan.receiverHeight]) include(cx, cy, cz);
  // Tallest off-screen caster whose shadow still reaches each visible corner.
  const tallest = plan.reach * y / flat;
  for (const [cx, cz] of corners) include(cx + towardX * plan.reach, tallest, cz + towardZ * plan.reach);
  const size = (axis: number): number => high[axis]! - low[axis]! + 2 * plan.padding;
  const texelWidth = Math.max(plan.texel, size(0) / (plan.mapWidth - 2));
  const texelHeight = Math.max(plan.texel, size(1) / (plan.mapHeight - 2));
  // Even counts keep both edges on the same whole-texel lattice as the window moves.
  const columns = Math.min(plan.mapWidth, 2 * Math.ceil(size(0) / texelWidth / 2));
  const rows = Math.min(plan.mapHeight, 2 * Math.ceil(size(1) / texelHeight / 2));
  const centreX = Math.round((low[0]! + high[0]!) / 2 / texelWidth) * texelWidth;
  const centreY = Math.round((low[1]! + high[1]!) / 2 / texelHeight) * texelHeight;
  const depth = size(2), centreZ = (low[2]! + high[2]!) / 2;
  // An orthographic camera loses nothing by standing further out.
  const distance = Math.max(plan.distance, depth / 2 + plan.padding + 1);
  return {
    // The engine measures the window from the camera, which shares the target's
    // across and along coordinates.
    target: {
      x: centreX * towardZ - centreY * y * towardX + centreZ * x,
      y: centreY * flat + centreZ * y,
      z: -centreX * towardX - centreY * y * towardZ + centreZ * z,
    },
    left: -columns * texelWidth / 2, right: columns * texelWidth / 2,
    bottom: -rows * texelHeight / 2, top: rows * texelHeight / 2,
    near: distance - depth / 2, far: distance + depth / 2, texelWidth, texelHeight,
  };
}

/** Ground whose casters can throw a shadow into the view; it extends only toward the sun. */
export function shadowCasterBounds(view: GroundBounds, sun: SunVector, reach = SHADOW_PLAN.reach): GroundBounds {
  const basis = sunBasis(sun, 0);
  if (!basis || !Number.isFinite(reach) || reach < 0 || view.min.x >= view.max.x || view.min.z >= view.max.z) {
    throw new Error('Invalid shadow caster request.');
  }
  const dx = basis.towardX * reach, dz = basis.towardZ * reach;
  return { min: { x: Math.min(view.min.x, view.min.x + dx), z: Math.min(view.min.z, view.min.z + dz) },
    max: { x: Math.max(view.max.x, view.max.x + dx), z: Math.max(view.max.z, view.max.z + dz) } };
}
