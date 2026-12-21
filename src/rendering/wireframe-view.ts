import {
  Color, DoubleSide, LessEqualDepth, MeshBasicMaterial, MeshStandardMaterial,
} from 'three/webgpu';
import type { Material, Object3D, Scene } from 'three/webgpu';

interface WireframeRenderer {
  autoClear: boolean;
}

type SceneNode = Object3D & {
  isLine?: boolean;
  isPoints?: boolean;
  isSprite?: boolean;
  isMesh?: boolean;
  isLight?: boolean;
  isHemisphereLight?: boolean;
  receiveShadow?: boolean;
  color?: Color;
  groundColor?: Color;
};

/**
 * Owner-requested inspection view: every triangle stays visible as a dark
 * wireframe over a flat grey face. The face pass is a lit standard material,
 * so sun angle, fill light and the existing shadow map decide the grey value;
 * vertex colors, textures and emissive art never reach the override.
 */
export function createWireframeView(scene: Scene, renderer: WireframeRenderer,
  shadow?: () => { autoUpdate: boolean } | undefined) {
  let enabled = false;
  const faceMaterial = new MeshStandardMaterial({
    color: 0xb4b4b4, roughness: 1, metalness: 0, flatShading: true, side: DoubleSide,
  });
  const lineMaterial = new MeshBasicMaterial({
    color: 0x161616, wireframe: true, side: DoubleSide, depthFunc: LessEqualDepth,
  });
  const background = new Color(0x8a8a8a);

  function render(draw: () => void): void {
    if (!enabled) { draw(); return; }
    const hidden: Object3D[] = [];
    const receivers: SceneNode[] = [];
    const lights: { node: SceneNode; color?: Color; ground?: Color }[] = [];
    scene.traverse(object => {
      const node = object as SceneNode;
      if ((node.isLine || node.isPoints || node.isSprite) && node.visible) {
        node.visible = false;
        hidden.push(node);
      }
      // Terrain normally receives shadows through its custom grade, not the
      // shadow map flag; the grey pass needs the flag on every mesh.
      if (node.isMesh && node.receiveShadow === false) {
        node.receiveShadow = true;
        receivers.push(node);
      }
      if (node.isLight && node.color) {
        lights.push({
          node,
          color: node.color.clone(),
          ...(node.isHemisphereLight && node.groundColor ? { ground: node.groundColor.clone() } : {}),
        });
        node.color.setRGB(1, 1, 1);
        node.groundColor?.setRGB(.32, .32, .32);
      }
    });
    const previousOverride: Material | null = scene.overrideMaterial;
    const previousBackground = scene.background;
    const previousBackgroundNode = scene.backgroundNode;
    const previousAutoClear = renderer.autoClear;
    const shadowState = shadow?.();
    const previousShadowAutoUpdate = shadowState?.autoUpdate;
    try {
      scene.background = background;
      scene.backgroundNode = null;
      scene.overrideMaterial = faceMaterial;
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
      for (const node of hidden) node.visible = true;
      for (const node of receivers) node.receiveShadow = false;
      for (const { node, color, ground } of lights) {
        if (color) node.color?.copy(color);
        if (ground) node.groundColor?.copy(ground);
      }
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
