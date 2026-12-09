import type { DirectionalLight, Node, NodeMaterial } from 'three/webgpu';
import { attribute, float, Fn, nodeObject, positionWorld, shadow, vec3 } from 'three/tsl';
import { planShadowWindow, SHADOW_PLAN, SUN_ATTRIBUTE, SUN_DIRECT, SUN_FILL, WATER_GRADE } from './shadow-plan.ts';
import type { GroundBounds, SunVector } from './shadow-plan.ts';

export interface ShadowSnapshot {
  /** Whether the renderer currently draws a shadow pass. */
  readonly enabled: boolean;
  readonly mapWidth: number;
  readonly mapHeight: number;
  /** Metres per texel across and along the sun direction; zero before the first frame. */
  readonly texelWidth: number;
  readonly texelHeight: number;
  /** Fitted window in metres, measured from the sun camera, and the world point it centres on. */
  readonly window: {
    readonly width: number;
    readonly height: number;
    readonly near: number;
    readonly far: number;
    readonly centre: SunVector;
  } | null;
}

/**
 * D-071: one shared pass for the fixed sun. Lit materials attenuate their direct
 * sun through it; unlit, already graded terrain multiplies out only the baked
 * direct term, so a surface turned away from the sun is never darkened twice.
 */
export function createSunShadow(sun: DirectionalLight, direction: SunVector, enabled: () => boolean) {
  const node = nodeObject(shadow(sun));
  sun.castShadow = true;
  // Lit materials reuse this node, so every receiver shares one pass and one map.
  // @types/three 0.187.0 omits the implemented per-shadow node override.
  (sun.shadow as typeof sun.shadow & { shadowNode?: Node }).shadowNode = node;
  sun.shadow.mapSize.set(SHADOW_PLAN.mapWidth, SHADOW_PLAN.mapHeight);
  sun.shadow.bias = SHADOW_PLAN.bias;
  // The engine's normal bias needs a normal attribute; terrain has none.
  sun.shadow.normalBias = 0;

  const packed = attribute(SUN_ATTRIBUTE, 'float');
  const exposure = packed.mod(2);
  const blend = packed.greaterThanEqual(1.5).select(WATER_GRADE, 1);
  const fill = vec3(...SUN_FILL), direct = vec3(...SUN_DIRECT);
  // Evaluated when a material is built: a disabled shadow pass leaves the shader entirely.
  // The shadow node yields one float, sun visibility; the engine's own light node types it the same way.
  const visibility = Fn((): Node<'float'> => enabled() ? node as unknown as Node<'float'> : float(1))();
  const shown = fill.add(direct.mul(exposure));
  const hidden = fill.add(direct.mul(exposure.mul(visibility)));
  const grade = () => hidden.mul(blend).add(blend.oneMinus()).div(shown.mul(blend).add(blend.oneMinus()));
  const lifted = positionWorld.add(vec3(0, SHADOW_PLAN.lift, 0));

  let current: ReturnType<typeof planShadowWindow> | undefined;
  return {
    /** Multiplies baked vertex color: 1 in sunlight, the fill-only ratio in shadow. */
    grade,
    /** Unlit receivers lift their lookup instead of offsetting along a missing normal. */
    receive(material: NodeMaterial): void { material.receivedShadowPositionNode = lifted; },
    /** Follow the visible ground with a window fitted once per frame. */
    fit(view: GroundBounds): void {
      current = planShadowWindow(view, direction);
      const { target } = current;
      const distance = (current.near + current.far) / 2;
      sun.target.position.set(target.x, target.y, target.z);
      sun.target.updateMatrixWorld();
      sun.position.set(target.x + direction.x * distance, target.y + direction.y * distance,
        target.z + direction.z * distance);
      const camera = sun.shadow.camera;
      camera.left = current.left;
      camera.right = current.right;
      camera.bottom = current.bottom;
      camera.top = current.top;
      camera.near = current.near;
      camera.far = current.far;
      camera.updateProjectionMatrix();
    },
    snapshot: (): ShadowSnapshot => ({ enabled: enabled(), mapWidth: SHADOW_PLAN.mapWidth,
      mapHeight: SHADOW_PLAN.mapHeight, texelWidth: current?.texelWidth ?? 0, texelHeight: current?.texelHeight ?? 0,
      window: current ? { width: current.right - current.left, height: current.top - current.bottom,
        near: current.near, far: current.far, centre: { ...current.target } } : null }),
    dispose(): void {
      node.dispose();
      sun.shadow.map = null;
      sun.castShadow = false;
    },
  };
}

export type SunShadow = ReturnType<typeof createSunShadow>;
