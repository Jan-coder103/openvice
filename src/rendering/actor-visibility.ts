import { AttachedBindMode, Box3, Matrix4, MeshStandardMaterial, StandardDrawingPipeline, Vector3, Vector4 } from 'three/webgpu';
import type { Bone, Camera, Object3D, SkinnedMesh } from 'three/webgpu';

/** A supported rig uses ordinary normalized, nonnegative linear blend skinning. */
const weightError = 1e-4;
type JointBox = { index: number; box: Box3 };
type JointBounds = { bone: Bone; center: Vector3; half: Vector3 };
type RigBounds = { joints: JointBounds[]; meshes: SkinnedMesh[]; pass: number; outside: boolean };
const skinMeshes = (root: Object3D) => {
  const result: SkinnedMesh[] = [];
  root.traverse(object => { if ((object as SkinnedMesh).isSkinnedMesh) result.push(object as SkinnedMesh); });
  return result;
};

export function buildJointBoxes(mesh: SkinnedMesh): JointBox[] | undefined {
  const { geometry, skeleton, bindMatrix } = mesh;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  if (mesh.bindMode !== AttachedBindMode || mesh.count !== 1 || !skeleton ||
    geometry.morphAttributes.position?.length || materials.some(m => !(m instanceof MeshStandardMaterial) || m.displacementMap)) return;
  const position = geometry.getAttribute('position'), index = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight');
  if (!position?.count || !index || !weight || position.itemSize !== 3 || index.itemSize !== 4 || weight.itemSize !== 4 ||
      index.count !== position.count || weight.count !== position.count) return;
  const spaces = skeleton.boneInverses.map(inverse => new Matrix4().multiplyMatrices(inverse, bindMatrix));
  const indices = new Vector4(), weights = new Vector4(), point = new Vector3();
  const boxes = new Map<number, Box3>();
  for (let vertex = 0; vertex < position.count; vertex++) {
    indices.set(index.getX(vertex), index.getY(vertex), index.getZ(vertex), index.getW(vertex));
    weights.set(weight.getX(vertex), weight.getY(vertex), weight.getZ(vertex), weight.getW(vertex));
    if (Math.abs(weights.x + weights.y + weights.z + weights.w - 1) > weightError) return;
    for (let slot = 0; slot < 4; slot++) {
      const w = weights.getComponent(slot), i = indices.getComponent(slot), space = spaces[i];
      if (!Number.isFinite(w) || w < 0 || !Number.isInteger(i) || !space || !skeleton.bones[i]) return;
      if (w === 0) continue;
      point.fromBufferAttribute(position, vertex).applyMatrix4(space);
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) return;
      let box = boxes.get(i);
      if (!box) { box = new Box3(); boxes.set(i, box); }
      box.expandByPoint(point);
    }
  }
  return boxes.size ? Array.from(boxes, ([index, box]) => ({ index, box })) : undefined;
}

export function updateActorBounds(joints: readonly JointBounds[], out: Box3, originMagnitude = 0): boolean {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  // Each skinned vertex is a weighted sum of points in these transformed boxes.
  // Attached skinning cancels the mesh's world matrix and inverse bind matrix.
  for (const { bone, center: { x, y, z }, half: { x: a, y: b, z: c } } of joints) {
    const m = bone.matrixWorld.elements;
    const px = m[0] * x + m[4] * y + m[8] * z + m[12];
    const py = m[1] * x + m[5] * y + m[9] * z + m[13];
    const pz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const rx = Math.abs(m[0]) * a + Math.abs(m[4]) * b + Math.abs(m[8]) * c;
    const ry = Math.abs(m[1]) * a + Math.abs(m[5]) * b + Math.abs(m[9]) * c;
    const rz = Math.abs(m[2]) * a + Math.abs(m[6]) * b + Math.abs(m[10]) * c;
    x0 = Math.min(x0, px - rx); x1 = Math.max(x1, px + rx);
    y0 = Math.min(y0, py - ry); y1 = Math.max(y1, py + ry);
    z0 = Math.min(z0, pz - rz); z1 = Math.max(z1, pz + rz);
  }
  const max = Math.max(-x0, -y0, -z0, x1, y1, z1);
  if (!joints.length || !Number.isFinite(max)) return false;
  // Cover tolerated weight quantization and GPU floating point at world scale.
  const pad = 0.005 + (max + originMagnitude) * (weightError + 2e-6);
  if (!Number.isFinite(pad)) return false;
  out.min.set(x0 - pad, y0 - pad, z0 - pad);
  out.max.set(x1 + pad, y1 + pad, z1 + pad);
  return true;
}

/** The sun and auxiliary cameras keep the original drawing pipeline behavior. */
export class ActorVisibilityPipeline extends StandardDrawingPipeline {
  private pass = 0;
  private readonly bounds = new Box3();
  private readonly actors = new WeakMap<Object3D, RigBounds>();
  private readonly sources = new WeakMap<Object3D, readonly (JointBox[] | undefined)[]>();

  private readonly view: Camera;
  constructor(view: Camera) { super(); this.view = view; }

  register = (rig: Object3D, source: Object3D): void => {
    let sourceBoxes = this.sources.get(source);
    if (!sourceBoxes) {
      sourceBoxes = skinMeshes(source).map(buildJointBoxes);
      this.sources.set(source, sourceBoxes);
    }
    const meshes = skinMeshes(rig);
    if (meshes.length !== sourceBoxes.length) return;
    const jointBoxes = new Map<Bone, Box3>();
    const registered: SkinnedMesh[] = [];
    for (const [i, mesh] of meshes.entries()) {
      const parts = sourceBoxes[i];
      if (!parts || mesh.bindMode !== AttachedBindMode || parts.some(p => !mesh.skeleton.bones[p.index])) continue;
      registered.push(mesh);
      for (const { index, box } of parts) {
        const bone = mesh.skeleton.bones[index]!;
        const current = jointBoxes.get(bone);
        if (current) current.union(box); else jointBoxes.set(bone, box.clone());
      }
    }
    if (!registered.length) return;
    const entry: RigBounds = {
      joints: Array.from(jointBoxes, ([bone, box]) => ({ bone, center: box.getCenter(new Vector3()), half: box.getSize(new Vector3()).multiplyScalar(.5) })),
      meshes: registered,
      pass: -1,
      outside: false,
    };
    for (const mesh of registered) this.actors.set(mesh, entry);
  };

  override begin(camera: Camera, context: unknown) {
    super.begin(camera, context);
    if (camera === this.view) this.pass++;
  }

  override isCulled(object: Object3D, camera: Camera): boolean {
    if (camera !== this.view || this._bundleDepth > 0 || object.frustumCulled || !(object as SkinnedMesh).isSkinnedMesh) return super.isCulled(object, camera);
    const actor = this.actors.get(object);
    if (!actor) return false;
    if (actor.pass !== this.pass) {
      actor.pass = this.pass;
      let originMagnitude = 0;
      for (const mesh of actor.meshes) {
        const m = mesh.matrixWorld.elements;
        originMagnitude = Math.max(originMagnitude, Math.abs(m[12]), Math.abs(m[13]), Math.abs(m[14]));
      }
      actor.outside = updateActorBounds(actor.joints, this.bounds, originMagnitude) && !this._frustum.intersectsBox(this.bounds);
    }
    return actor.outside;
  }
}
