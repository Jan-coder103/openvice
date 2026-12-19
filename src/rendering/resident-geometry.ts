import { PropertyBinding } from 'three/webgpu';
import type { AnimationClip, Mesh, Object3D, SkinnedMesh } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const parts = ['body', 'attach-hair-mesh', 'attach-top-mesh', 'attach-bottom-mesh', 'attach-feet-mesh'];

/** Combine only the compatible opaque parts of the shipped rig, before it is ever rendered or cloned. */
export function combineResidentGeometry(root: Object3D, clips: readonly AnimationClip[]): boolean {
  const meshes: SkinnedMesh[] = [];
  let incompatible = false;
  root.traverse(node => {
    if (!(node as Mesh).isMesh) return;
    if ((node as SkinnedMesh).isSkinnedMesh) meshes.push(node as SkinnedMesh);
    else incompatible = true;
  });
  const body = meshes[0];
  if (incompatible || !body || meshes.length !== parts.length ||
      Array.isArray(body.material) || body.material.transparent || body.material.opacity !== 1) return false;

  root.updateMatrixWorld(true);
  const bones = new Set<Object3D>(body.skeleton.bones);
  // Only bones may animate: the bind-space relationship of the five mesh nodes must remain fixed.
  for (const clip of clips) for (const track of clip.tracks) {
    const target = PropertyBinding.parseTrackName(track.name);
    const node = PropertyBinding.findNode(root, target.nodeName);
    if (!node || !bones.has(node as Object3D) || target.objectName ||
        !['quaternion', 'position', 'scale'].includes(target.propertyName)) return false;
  }
  for (const [i, mesh] of meshes.entries()) {
    const { geometry, skeleton } = mesh;
    if (mesh.name !== parts[i] || !mesh.visible || mesh.material !== body.material ||
        mesh.layers.mask !== body.layers.mask || mesh.renderOrder !== body.renderOrder ||
        (i > 0 && (mesh.children.length || bones.has(mesh))) ||
        mesh.bindMode !== body.bindMode || !mesh.bindMatrix.equals(body.bindMatrix) ||
        !mesh.matrixWorld.equals(body.matrixWorld) ||
        skeleton.bones.length !== body.skeleton.bones.length ||
        skeleton.bones.some((bone, j) => bone !== body.skeleton.bones[j] ||
          !skeleton.boneInverses[j]?.equals(body.skeleton.boneInverses[j]!)) ||
        !geometry.index || geometry.index.count % 3 || geometry.groups.length ||
        geometry.drawRange.start !== 0 || geometry.drawRange.count < geometry.index.count ||
        Object.keys(geometry.morphAttributes).length) return false;
    for (let parent = mesh.parent; parent; parent = parent.parent) {
      if (!parent.visible || bones.has(parent) || (parent as Mesh).isMesh) return false;
    }
  }

  const originalGeometries = [...new Set(meshes.map(mesh => mesh.geometry))];
  const merged = mergeGeometries(meshes.map(mesh => mesh.geometry), false);
  if (!merged) return false;
  body.geometry = merged;
  const unusedSkeletons = new Set(meshes.slice(1).map(mesh => mesh.skeleton));
  unusedSkeletons.delete(body.skeleton);
  for (const mesh of meshes.slice(1)) mesh.removeFromParent();
  for (const geometry of originalGeometries) geometry.dispose();
  for (const skeleton of unusedSkeletons) skeleton.dispose();
  return true;
}
