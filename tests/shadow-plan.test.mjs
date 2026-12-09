import test from 'node:test';
import assert from 'node:assert/strict';
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three/webgpu';
import {
  bakeSun, planShadowWindow, shadowCasterBounds, sunShadowFactor,
  SHADOW_PLAN, SUN_DIRECT, SUN_FILL, WATER_GRADE,
} from '../src/rendering/shadow-plan.ts';
import { DEFAULT_WALKING_CAMERA, getWalkingCameraPlacement } from '../src/rendering/index.ts';

const elevation = 22 * Math.PI / 180;
const sun = { x: -Math.cos(elevation) * Math.SQRT1_2, y: Math.sin(elevation), z: Math.cos(elevation) * Math.SQRT1_2 };
const view = { min: { x: -30, z: -20 }, max: { x: 30, z: 14 } };
const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `${actual} should be within ${tolerance} of ${expected}`);

/** The engine's own sun camera for a planned window. */
function sunCamera(window, direction = sun) {
  const camera = new OrthographicCamera(window.left, window.right, window.top, window.bottom, window.near, window.far);
  const distance = (window.near + window.far) / 2;
  camera.position.set(window.target.x + direction.x * distance,
    window.target.y + direction.y * distance, window.target.z + direction.z * distance);
  camera.lookAt(window.target.x, window.target.y, window.target.z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}
/** Where a world point falls on the sun camera's own across and along axes. */
function axisCoordinates(point, direction = sun) {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  const y = direction.y / length, flat = Math.hypot(direction.x, direction.z) / length;
  const towardX = direction.x / length / flat, towardZ = direction.z / length / flat;
  return { across: point.x * towardZ - point.z * towardX,
    along: flat * point.y - y * (point.x * towardX + point.z * towardZ) };
}
const groundView = (aspect) => {
  const config = DEFAULT_WALKING_CAMERA;
  const { position, target } = getWalkingCameraPlacement({ x: 5, y: 0.92, z: -7 }, config);
  const camera = new PerspectiveCamera(config.fov, aspect, 0.1, 300);
  camera.position.set(position.x, position.y, position.z);
  camera.rotation.set(-config.pitchDegrees * Math.PI / 180, 0, 0, 'YXZ');
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const points = [-1, 1].flatMap(x => [-1, 1].map(y => {
    const ray = new Vector3(x, y, 0).unproject(camera).sub(camera.position).normalize();
    return camera.position.clone().addScaledVector(ray, -camera.position.y / ray.y);
  }));
  return { min: { x: Math.min(...points.map(p => p.x)), z: Math.min(...points.map(p => p.z)) },
    max: { x: Math.max(...points.map(p => p.x)), z: Math.max(...points.map(p => p.z)) } };
};

/** Visible receivers and the tops of the tallest casters that can shade them. */
function relevantPoints(bounds, direction = sun, plan = SHADOW_PLAN) {
  const flat = Math.hypot(direction.x, direction.z);
  const toward = { x: direction.x / flat, z: direction.z / flat };
  const receivers = [], casters = [];
  for (const x of [bounds.min.x, bounds.max.x, (bounds.min.x + bounds.max.x) / 2]) {
    for (const z of [bounds.min.z, bounds.max.z, (bounds.min.z + bounds.max.z) / 2]) {
      for (const y of [-0.15, 0, 3, plan.receiverHeight]) receivers.push(new Vector3(x, y, z));
      for (const height of [0, 3, plan.reach * direction.y / flat]) {
        const offset = height * flat / direction.y;
        casters.push(new Vector3(x + toward.x * offset, height, z + toward.z * offset));
      }
    }
  }
  return { receivers, casters };
}

test("the shadow window holds visible receivers and off-screen caster tops in the engine's own sun camera", () => {
  for (const aspect of [16 / 9, 900 / 640, 4 / 3]) {
    const bounds = groundView(aspect);
    const window = planShadowWindow(bounds, sun);
    const camera = sunCamera(window);
    const inside = (point) => {
      const ndc = point.clone().project(camera);
      return Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && Math.abs(ndc.z) <= 1;
    };
    const { receivers, casters } = relevantPoints(bounds);
    for (const point of [...receivers, ...casters]) assert.ok(inside(point), `${point.toArray()} leaves the shadow window at ${aspect}`);
    // The window is fitted, not padded: visible ground nearly reaches the across-sun edges.
    const edge = Math.max(...receivers.map(point => Math.abs(point.clone().project(camera).x)));
    assert.ok(edge > 0.9 && edge <= 1, `visible ground reaches ${edge} of the window`);
  }
});

test('shadow edges stay on a fixed texel lattice while the window follows the view', () => {
  const first = planShadowWindow(view, sun);
  assert.equal(first.texelWidth, SHADOW_PLAN.texel);
  assert.equal(first.texelHeight, SHADOW_PLAN.texel);
  const origin = axisCoordinates(first.target);
  const moves = [[0.01, 0], [0.37, -0.11], [7, 3], [-4.25, 12.5]];
  for (const [dx, dz] of moves) {
    const moved = planShadowWindow({ min: { x: view.min.x + dx, z: view.min.z + dz },
      max: { x: view.max.x + dx, z: view.max.z + dz } }, sun);
    assert.equal(moved.right - moved.left, first.right - first.left);
    assert.equal(moved.top - moved.bottom, first.top - first.bottom);
    assert.equal(moved.near, first.near);
    assert.equal(moved.far, first.far);
    // The window centre only ever moves in whole texels, so its world edges never crawl.
    const at = axisCoordinates(moved.target);
    const stepsX = (at.across - origin.across) / first.texelWidth, stepsY = (at.along - origin.along) / first.texelHeight;
    close(stepsX, Math.round(stepsX), 1e-6);
    close(stepsY, Math.round(stepsY), 1e-6);
  }
});

test('a view wider than the map enlarges texels instead of leaving the shadow map', () => {
  const wide = planShadowWindow({ min: { x: -200, z: -200 }, max: { x: 200, z: 200 } }, sun);
  assert.ok(wide.texelWidth > SHADOW_PLAN.texel && wide.texelHeight > SHADOW_PLAN.texel);
  assert.ok((wide.right - wide.left) / wide.texelWidth <= SHADOW_PLAN.mapWidth + 1e-6);
  assert.ok((wide.top - wide.bottom) / wide.texelHeight <= SHADOW_PLAN.mapHeight + 1e-6);
  const { receivers, casters } = relevantPoints({ min: { x: -200, z: -200 }, max: { x: 200, z: 200 } });
  const camera = sunCamera(wide);
  for (const point of [...receivers, ...casters]) {
    const ndc = point.clone().project(camera);
    assert.ok(Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && Math.abs(ndc.z) <= 1);
  }
});

test('the window follows the sun direction it is given', () => {
  for (const [degrees, azimuth] of [[35, 0.3], [60, -2.1], [15, 3]]) {
    const angle = degrees * Math.PI / 180;
    const direction = { x: Math.cos(angle) * Math.cos(azimuth), y: Math.sin(angle), z: Math.cos(angle) * Math.sin(azimuth) };
    const window = planShadowWindow(view, direction);
    const camera = sunCamera(window, direction);
    const { receivers, casters } = relevantPoints(view, direction);
    for (const point of [...receivers, ...casters]) {
      const ndc = point.clone().project(camera);
      assert.ok(Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && Math.abs(ndc.z) <= 1, `${point.toArray()} leaves a ${degrees} degree window`);
    }
  }
});

/** The F018 grade as written before shadows existed. */
function referenceShade(positions, colors) {
  const result = colors.slice();
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const ax = positions[i + 3] - positions[i], ay = positions[i + 4] - positions[i + 1], az = positions[i + 5] - positions[i + 2];
    const bx = positions[i + 6] - positions[i], by = positions[i + 7] - positions[i + 1], bz = positions[i + 8] - positions[i + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    const length = Math.hypot(x, y, z);
    if (length === 0) continue;
    const facing = Math.max(0, Math.min(1, (x * sun.x + y * sun.y + z * sun.z) / length));
    const blend = positions[i + 1] < 0 && positions[i + 4] < 0 && positions[i + 7] < 0 ? WATER_GRADE : 1;
    const red = 1 + blend * (0.72 + 1.36 * facing - 1), green = 1 + blend * (0.74 + 0.89 * facing - 1);
    const blue = 1 + blend * (0.78 + 0.34 * facing - 1);
    for (let j = i; j < i + 9; j += 3) {
      result[j] *= red; result[j + 1] *= green; result[j + 2] *= blue;
    }
  }
  return result;
}

test('the sun bake keeps the F018 grade and reports each triangle\'s exposure', () => {
  let state = 11;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013902231) | 0) >>> 0) / 0x100000000;
  const triangles = [
    [[0, 0, 0], [4, 0, 0], [0, 0, 4]],                 // ground, faces down
    [[0, 0, 0], [0, 0, 4], [4, 0, 0]],                 // ground, faces up
    [[0, 0, 0], [0, 3, 0], [2, 0, 0]],                 // north wall
    [[0, 0, 0], [2, 0, 0], [0, 3, 0]],                 // south wall
    [[0, 0, 0], [0, 0, 0], [1, 1, 1]],                 // degenerate
    [[0, -2, 0], [4, -2, 0], [0, -2, 4]],              // water, faces down
    [[0, -2, 0], [0, -2, 4], [4, -2, 0]],              // water, faces up
  ];
  const positions = [], colors = [];
  for (const triangle of triangles) for (const vertex of triangle) {
    positions.push(...vertex);
    colors.push(random(), random(), random());
  }
  const source = new Float32Array(positions), base = new Float32Array(colors);
  const bake = bakeSun(source, base, sun);
  assert.deepEqual(bake.colors, referenceShade(source, base));
  assert.deepEqual(base, new Float32Array(colors), 'source colors stay untouched');
  const ground = Math.sin(elevation), south = Math.cos(elevation) * Math.SQRT1_2;
  const expected = [0, ground, 0, south, 0, 2, ground + 2];
  bake.facing.forEach((value, index) => close(value, expected[Math.floor(index / 3)], 1e-7));
  assert.equal(bake.facing.length, source.length / 3);
  assert.throws(() => bakeSun(new Float32Array(8), base, sun), /Invalid sun bake/);
});

test('the shadow factor removes exactly the baked direct sun', () => {
  const ground = Math.sin(elevation);
  for (let channel = 0; channel < 3; channel++) {
    const baked = SUN_FILL[channel] + SUN_DIRECT[channel] * ground;
    close(baked * sunShadowFactor(ground, 0, channel), SUN_FILL[channel], 1e-12);
    close(baked * sunShadowFactor(ground, 1, channel), baked, 1e-12);
    close(baked * sunShadowFactor(ground, 0.5, channel), SUN_FILL[channel] + SUN_DIRECT[channel] * ground * 0.5, 1e-12);
    // A surface turned away from the sun carries no direct term and is not darkened twice.
    assert.equal(sunShadowFactor(0, 0, channel), 1);
    // Below-grade water keeps its weaker grade.
    const water = 1 + WATER_GRADE * (baked - 1);
    close(water * sunShadowFactor(ground + 2, 0, channel), 1 + WATER_GRADE * (SUN_FILL[channel] - 1), 1e-12);
  }
  assert.throws(() => sunShadowFactor(ground, Number.NaN, 0), /Invalid shadow factor/);
  assert.throws(() => sunShadowFactor(ground, 1, 3), /Invalid shadow factor/);
});

test('caster ground extends only toward the sun and scales with the reach', () => {
  const casters = shadowCasterBounds(view, sun);
  const flat = Math.hypot(sun.x, sun.z);
  const dx = sun.x / flat * SHADOW_PLAN.reach, dz = sun.z / flat * SHADOW_PLAN.reach;
  assert.deepEqual(casters, { min: { x: view.min.x + dx, z: view.min.z }, max: { x: view.max.x, z: view.max.z + dz } });
  assert.ok(casters.min.x < view.min.x && casters.max.z > view.max.z);
  assert.deepEqual(shadowCasterBounds(view, sun, 0), view);
  // A sun in the south throws shadows north, so only southern ground can shade the view.
  const southern = shadowCasterBounds(view, { x: 0, y: 0.5, z: Math.sqrt(0.75) }, 10);
  assert.equal(southern.max.z, view.max.z + 10);
  assert.equal(southern.min.z, view.min.z);
  assert.deepEqual({ x: southern.min.x, z: southern.max.x }, { x: view.min.x, z: view.max.x });
});

test('impossible shadow requests reject instead of producing a wrong window', () => {
  assert.throws(() => planShadowWindow(view, { x: 0, y: 0, z: 0 }), /too low|Invalid/);
  assert.throws(() => planShadowWindow(view, { x: 0, y: -1, z: 0 }), /too low|Invalid/);
  assert.throws(() => planShadowWindow(view, { x: 0, y: Math.sin(0.05), z: Math.cos(0.05) }), /too low/);
  assert.throws(() => planShadowWindow({ min: { x: Number.NaN, z: 0 }, max: { x: 1, z: 1 } }, sun), /Invalid/);
  assert.throws(() => planShadowWindow({ min: { x: 1, z: 0 }, max: { x: 1, z: 1 } }, sun), /Invalid/);
  // A view too deep for the default camera distance moves the sun camera out instead of failing.
  const deep = planShadowWindow({ min: { x: -900, z: -900 }, max: { x: 900, z: 900 } }, sun);
  assert.ok(deep.near > 0 && deep.far > deep.near && deep.near + deep.far > 2 * SHADOW_PLAN.distance);
  assert.throws(() => shadowCasterBounds(view, sun, -1), /Invalid/);
});
