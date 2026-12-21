import {
  Color, DoubleSide, LessEqualDepth, MeshBasicMaterial, MeshBasicNodeMaterial,
} from 'three/webgpu';
import type { InstancedBufferAttribute, Material, Node, NodeMaterial, Object3D, Scene } from 'three/webgpu';
import { diffuseColor, float, mix, vec4 } from 'three/tsl';

interface WireframeRenderer {
  autoClear: boolean;
}

type SceneNode = Object3D & {
  isLine?: boolean;
  isPoints?: boolean;
  isSprite?: boolean;
  isMesh?: boolean;
  isInstancedMesh?: boolean;
  instanceColor?: InstancedBufferAttribute | null;
  receiveShadow?: boolean;
};

/** Face grey in sunlight; cast shadow multiplies it down to dark grey. */
const FACE_GREY = 0xc8c8c8;
const SHADOW_FACTOR = .16;

/**
 * Owner-requested inspection view: the world is one uniform grey, darkened
 * only where the real shadow map hides the sun, with every triangle drawn
 * as a dark wireframe line over it. Shadow is not shading: the face pass is
 * unlit, so face normals, sun angle and fill light never change the grey;
 * the only per-pixel term is shadow visibility (1 in sun, 0 in cast
 * shadow). Vertex colors, textures, emissive art and instance colours
 * never reach the override, so the view stays strictly colourless.
 */
export function createWireframeView(scene: Scene, renderer: WireframeRenderer,
  shadow?: () => { autoUpdate: boolean; intensity: number } | undefined,
  visibility?: Node<'float'>, receive?: (material: NodeMaterial) => void) {
  let enabled = false;
  const faceMaterial = new MeshBasicNodeMaterial({
    color: FACE_GREY, side: DoubleSide, fog: false,
  });
  // Uniform grey times the shadow factor; alpha stays opaque so glass and
  // other translucent art read as plain geometry in this view.
  const factor = visibility
    ? mix(float(SHADOW_FACTOR), float(1), visibility.clamp(0, 1))
    : float(1);
  faceMaterial.outputNode = vec4(diffuseColor.rgb.mul(factor), 1);
  // Terrain has no normal attribute; lift the shadow lookup like the
  // graded terrain material does instead of offsetting along a normal.
  receive?.(faceMaterial);
  const lineMaterial = new MeshBasicMaterial({
    color: 0x161616, wireframe: true, side: DoubleSide, depthFunc: LessEqualDepth, fog: false,
  });
  const background = new Color(0x8a8a8a);

  function render(draw: () => void): void {
    if (!enabled) { draw(); return; }
    const hidden: Object3D[] = [];
    const receivers: SceneNode[] = [];
    const instanceColors: { node: SceneNode; color: InstancedBufferAttribute }[] = [];
    scene.traverse(object => {
      const node = object as SceneNode;
      if ((node.isLine || node.isPoints || node.isSprite) && node.visible) {
        node.visible = false;
        hidden.push(node);
      }
      if (node.isMesh && node.receiveShadow === false) {
        node.receiveShadow = true;
        receivers.push(node);
      }
      // Instance colours multiply even the override material; detach them so
      // tinted batches cannot leak colour into the grey pass.
      if (node.isInstancedMesh && node.instanceColor) {
        instanceColors.push({ node, color: node.instanceColor });
        node.instanceColor = null;
      }
    });
    const previousOverride: Material | null = scene.overrideMaterial;
    const previousBackground = scene.background;
    const previousBackgroundNode = scene.backgroundNode;
    const previousAutoClear = renderer.autoClear;
    const shadowState = shadow?.();
    const previousShadowAutoUpdate = shadowState?.autoUpdate;
    const previousShadowIntensity = shadowState?.intensity;
    try {
      scene.background = background;
      scene.backgroundNode = null;
      scene.overrideMaterial = faceMaterial;
      // Full strength, so visibility is a true 0..1 sun-visibility term and
      // cast shadow reaches the dark factor instead of the day/night grade.
      if (shadowState) shadowState.intensity = 1;
      draw();
      // Lines share the face depth; LessEqualDepth keeps them from z-fighting
      // away, and the shadow map from the face pass is reused as-is.
      renderer.autoClear = false;
      if (shadowState) shadowState.autoUpdate = false;
      scene.overrideMaterial = lineMaterial;
      draw();
    } finally {
      scene.overrideMaterial = previousOverride;
      scene.background = previousBackground;
      scene.backgroundNode = previousBackgroundNode;
      renderer.autoClear = previousAutoClear;
      if (shadowState && previousShadowAutoUpdate !== undefined) shadowState.autoUpdate = previousShadowAutoUpdate;
      if (shadowState && previousShadowIntensity !== undefined) shadowState.intensity = previousShadowIntensity;
      for (const node of hidden) node.visible = true;
      for (const node of receivers) node.receiveShadow = false;
      for (const { node, color } of instanceColors) node.instanceColor = color;
    }
  }

  return {
    render,
    setEnabled(next: boolean): void { enabled = next; },
    snapshot: () => ({ enabled }),
    dispose(): void {
      faceMaterial.dispose();
      lineMaterial.dispose();
    },
  };
}
