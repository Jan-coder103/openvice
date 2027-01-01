import { AnimationMixer, Box3, BufferGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Matrix3, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import type { AnimationAction, AnimationClip, Material, Mesh, Object3D, SkinnedMesh } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import { RAT_MODEL_ID } from '../wildlife/index.ts';
import { prepareDetachedMaterial, type PrepareMaterial } from './material-warmup.ts';
import { sampleResidentReaction } from './resident-reaction.ts';
import type { WildlifePose, WildlifeSite, WildlifeVisual } from '../wildlife/index';

type State = 'loading' | 'ready' | 'unavailable';
type BakedPart = { geometry: BufferGeometry; material: Material | Material[] };
type Source = { root: Object3D; idle: AnimationClip | undefined; walk: AnimationClip; bottom: number; clone: (source: Object3D)=>Object3D; baked?: BakedPart[] };
type Rig = { root: Object3D; mixer: AnimationMixer; idle: AnimationAction | undefined; walk: AnimationAction; moving?: boolean; time?: number };
type Pool = { mesh: InstancedMesh; capacity: number; count: number; owners: (Actor | null)[] };
type Actor = { site: WildlifeSite; mode: 'live' | 'static'; pivot: Group; pose?: WildlifePose; rig?: Rig;
  parts?: { pool: Pool; index: number }[]; bottom?: number };
type Cache = { state: State; source?: Source; pending?: Promise<void> };
// Immutable sources are shared by model+clip (dense markers of one
// model fetch/parse/bake once); each live rig stays independent,
// static overflow shares baked geometry through instanced pools.

function configureMeshes(root: Object3D, model: string, subject?: string): void {
  root.traverse(object=>{
    const mesh = object as SkinnedMesh;
    if (mesh.isSkinnedMesh) mesh.frustumCulled = false;
    if (mesh.isMesh) {
      mesh.userData.traceAssetId = model;
      if (subject) mesh.userData.traceSubjectId = subject;
      mesh.castShadow = mesh.receiveShadow = true;
    }
  });
}

function disposeSkeletons(root: Object3D): void {
  const skeletons = new Set<SkinnedMesh['skeleton']>();
  root.traverse(object=>{
    const mesh = object as SkinnedMesh;
    if (mesh.isSkinnedMesh) skeletons.add(mesh.skeleton);
  });
  for (const skeleton of skeletons) skeleton.dispose();
}
function disposeSource(root: Object3D): void {
  disposeSkeletons(root);
  const geometries = new Set<Mesh['geometry']>(), materials = new Set<Exclude<Mesh['material'], unknown[]>>();
  root.traverse(object=>{
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  geometries.forEach(geometry=>geometry.dispose());
  materials.forEach(material=>material.dispose());
}

/** Lazy, session-owned caches. Each local animal owns its independent rig and mixer. */
export function createWildlifeLayer(parent: Object3D, assets: AssetRegistry, registerBounds?: (rig: Object3D, source: Object3D) => void,
  prepareMaterial?: PrepareMaterial, prepareAll = false) {
  const abort = new AbortController();
  const sourceKey = (site: WildlifeSite) => `${site.model}:${site.clip}`;
  const sources = new Map<string,Cache>();
  const siteSources = new Map<string,Cache>();
  const actors = new Map<WildlifeSite['id'],Actor>();
  const pools = new Map<string,Pool>();
  const scratchMatrix = new Matrix4(), scratchQuat = new Quaternion(),
    scratchPos = new Vector3(), scratchScale = new Vector3();
  function staticMatrix(actor: Actor, out: Matrix4): Matrix4 {
    const pose = actor.pose, scale = actor.site.scale;
    if (!pose) return out.makeScale(0,0,0);
    scratchQuat.setFromAxisAngle(scratchPos.set(0,1,0), pose.yaw);
    return out.compose(
      new Vector3(pose.x, pose.y - (actor.bottom ?? 0) * scale, pose.z),
      scratchQuat, scratchScale.setScalar(scale));
  }
  function move(actor: Actor, pose: WildlifePose): void {
    actor.pose = pose;
    if (actor.mode === 'static') {
      // Overflow art: one instance matrix per part, no rig/mixer.
      if (actor.parts) for (const part of actor.parts) {
        part.pool.mesh.setMatrixAt(part.index, staticMatrix(actor, scratchMatrix));
        part.pool.mesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }
    // Knocked-down authored actor: same reaction pitch/lift/offset
    // as the resident rig, applied to the authored GLB pivot.
    const reaction = pose.reaction ? sampleResidentReaction(pose.reaction) : undefined;
    const offset = reaction?.offset ?? 0;
    actor.pivot.position.set(pose.x - Math.sin(pose.yaw) * offset,
      pose.y + (reaction?.lift ?? 0), pose.z - Math.cos(pose.yaw) * offset);
    actor.pivot.rotation.set(reaction?.pitch ?? 0, pose.yaw, 0, 'YXZ');
    const rig = actor.rig;
    if (!rig) return;
    if (rig.moving !== pose.moving) {
      if (!rig.idle) {
        // A walk-only rig holds its last sampled pose during patrol pauses.
        if (rig.moving === undefined) rig.walk.play();
        rig.walk.paused = !pose.moving;
      } else {
        const current = pose.moving ? rig.walk : rig.idle;
        const previous = rig.moving === undefined ? undefined : rig.moving ? rig.walk : rig.idle;
        current.reset().play();
        if (previous) previous.crossFadeTo(current,.16,false);
      }
      rig.moving = pose.moving;
    }
    rig.mixer.update(Math.max(0,pose.seconds-(rig.time??pose.seconds)));
    rig.time = pose.seconds;
  }
  function detach(actor: Actor): void {
    if (actor.parts) {
      for (const part of actor.parts) {
        const pool = part.pool, last = pool.count - 1;
        const moved = pool.owners[last] ?? null;
        pool.owners[part.index] = moved;
        pool.owners[last] = null;
        pool.count = last;
        pool.mesh.count = last;
        if (moved && moved !== actor) {
          const slot = moved.parts!.find(entry => entry.pool === pool)!;
          slot.index = part.index;
          pool.mesh.setMatrixAt(part.index, staticMatrix(moved, scratchMatrix));
        }
        pool.mesh.instanceMatrix.needsUpdate = true;
      }
      delete actor.parts;
    }
    if (!actor.rig) return;
    const {root,mixer} = actor.rig;
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    disposeSkeletons(root);
    root.removeFromParent();
    delete actor.rig;
  }
  // Bake the authored idle pose (walk t=0 without idle) into plain
  // unskinned geometry once per model: overflow actors then cost an
  // instance matrix each, however many markers the document holds.
  function bakeStatic(source: Source): BakedPart[] {
    if (source.baked) return source.baked;
    const root = source.clone(source.root);
    const mixer = new AnimationMixer(root);
    mixer.clipAction(source.idle ?? source.walk).play();
    mixer.update(0);
    root.updateMatrixWorld(true);
    const parts: BakedPart[] = [];
    const point = new Vector3(), normal = new Vector3(), sum = new Vector3(),
      sumNormal = new Vector3(), matrix = new Matrix4(),
      normalMatrix = new Matrix3();
    root.traverse(object=>{
      const mesh = object as SkinnedMesh;
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry;
      const position = geometry.getAttribute('position');
      const sourceNormal = geometry.getAttribute('normal');
      const baked = new BufferGeometry();
      const positions = new Float32Array(position.count * 3);
      const normals = new Float32Array(position.count * 3);
      if (mesh.isSkinnedMesh) {
        mesh.skeleton.update();
        const skinIndex = geometry.getAttribute('skinIndex');
        const skinWeight = geometry.getAttribute('skinWeight');
        const boneMatrices = mesh.skeleton.boneMatrices;
        for (let vertex = 0; vertex < position.count; vertex++) {
          point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.bindMatrix);
          if (sourceNormal) normal.fromBufferAttribute(sourceNormal, vertex);
          sum.set(0,0,0); sumNormal.set(0,0,0);
          for (let slot = 0; slot < 4; slot++) {
            const weight = skinWeight.getComponent(vertex, slot);
            if (!weight) continue;
            const index = skinIndex.getComponent(vertex, slot);
            matrix.fromArray(boneMatrices!, index * 16);
            sum.addScaledVector(point.clone().applyMatrix4(matrix), weight);
            if (sourceNormal) {
              normalMatrix.getNormalMatrix(matrix);
              sumNormal.addScaledVector(normal.clone().applyMatrix3(normalMatrix), weight);
            }
          }
          sum.applyMatrix4(mesh.bindMatrixInverse).applyMatrix4(mesh.matrixWorld);
          positions.set([sum.x,sum.y,sum.z], vertex * 3);
          if (sourceNormal) {
            normalMatrix.getNormalMatrix(mesh.matrixWorld);
            sumNormal.applyMatrix3(normalMatrix).normalize();
            normals.set([sumNormal.x,sumNormal.y,sumNormal.z], vertex * 3);
          }
        }
      } else {
        normalMatrix.getNormalMatrix(mesh.matrixWorld);
        for (let vertex = 0; vertex < position.count; vertex++) {
          point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
          positions.set([point.x,point.y,point.z], vertex * 3);
          if (sourceNormal) {
            normal.fromBufferAttribute(sourceNormal, vertex)
              .applyMatrix3(normalMatrix).normalize();
            normals.set([normal.x,normal.y,normal.z], vertex * 3);
          }
        }
      }
      baked.setAttribute('position', new Float32BufferAttribute(positions,3));
      if (sourceNormal)
        baked.setAttribute('normal', new Float32BufferAttribute(normals,3));
      const uv = geometry.getAttribute('uv');
      if (uv) baked.setAttribute('uv', uv.clone());
      const color = geometry.getAttribute('color');
      if (color) baked.setAttribute('color', color.clone());
      if (geometry.index) baked.setIndex(geometry.index.clone());
      baked.computeBoundingSphere();
      parts.push({geometry:baked, material:mesh.material});
    });
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    disposeSkeletons(root);
    source.baked = parts;
    return parts;
  }
  function installStatic(actor: Actor, source: Source): void {
    actor.bottom = source.bottom;
    actor.parts = bakeStatic(source).map((part, partIndex)=>{
      const key = sourceKey(actor.site) + ':' + partIndex;
      let pool = pools.get(key);
      if (!pool) {
        const mesh = new InstancedMesh(part.geometry, part.material, 16);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.userData.traceAssetId = actor.site.model;
        parent.add(mesh);
        pool = {mesh, capacity:16, count:0, owners:[]};
        pools.set(key, pool);
      }
      if (pool.count >= pool.capacity) {
        const grown = new InstancedMesh(part.geometry, part.material,
          pool.capacity * 2);
        grown.castShadow = grown.receiveShadow = true;
        grown.frustumCulled = false;
        grown.userData.traceAssetId = actor.site.model;
        for (let i = 0; i < pool.count; i++) {
          pool.mesh.getMatrixAt(i, scratchMatrix);
          grown.setMatrixAt(i, scratchMatrix);
        }
        grown.count = pool.count;
        parent.add(grown);
        pool.mesh.removeFromParent();
        pool.mesh.dispose();
        pool.mesh = grown;
        pool.capacity *= 2;
      }
      const index = pool.count++;
      pool.owners[index] = actor;
      pool.mesh.count = pool.count;
      pool.mesh.setMatrixAt(index, staticMatrix(actor, scratchMatrix));
      pool.mesh.instanceMatrix.needsUpdate = true;
      return {pool, index};
    });
  }
  function install(actor: Actor, source: Source): void {
    if (actor.mode === 'static') { installStatic(actor, source); return; }
    const root = source.clone(source.root);
    root.scale.multiplyScalar(actor.site.scale);
    root.position.y -= source.bottom*actor.site.scale;
    configureMeshes(root, actor.site.model, actor.site.id);
    const mixer = new AnimationMixer(root);
    actor.rig = {root,mixer,idle:source.idle ? mixer.clipAction(source.idle) : undefined,walk:mixer.clipAction(source.walk)};
    actor.pivot.add(root);
    registerBounds?.(root, source.root);
    if (actor.pose) move(actor,actor.pose);
  }
  async function load(site: WildlifeSite, cache: Cache): Promise<void> {
    let root: Object3D | undefined;
    try {
      if (!['wildlife','characters'].includes(assets.getModel(site.model).category)) throw Error('Unexpected wildlife category.');
      const [{GLTFLoader},{clone},response] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js'),
        fetch(assets.getModelUrl(site.model),{signal:abort.signal}),
      ]);
      if (!response.ok) throw Error('Wildlife model unavailable.');
      const data = await response.arrayBuffer();
      if (abort.signal.aborted) return;
      const gltf = await new GLTFLoader().parseAsync(data,'');
      root = gltf.scene;
      if (abort.signal.aborted) { disposeSource(root); return; }
      const idle = gltf.animations.find(clip=>clip.name==='Idle' && clip.duration>0);
      const walk = gltf.animations.find(clip=>clip.name===site.clip && clip.duration>0);
      const bottom = new Box3().setFromObject(root).min.y;
      if (!walk || !Number.isFinite(bottom)) throw Error('Wildlife rig or clips unavailable.');
      if (prepareMaterial && (prepareAll || site.model===RAT_MODEL_ID)) {
        // Match the live rig's skinning and shadow flags without adding the
        // source to the scene or drawing it. Live clones share its materials.
        configureMeshes(root, site.model);
        await prepareDetachedMaterial(prepareMaterial,site.model,root);
        if (abort.signal.aborted) { disposeSource(root); return; }
      }
      cache.source = {root,idle,walk,bottom,clone};
      for (const actor of actors.values())
        if (sourceKey(actor.site)===sourceKey(site)) install(actor, cache.source);
      cache.state = 'ready';
    } catch {
      for (const actor of actors.values())
        if (sourceKey(actor.site)===sourceKey(site)) detach(actor);
      delete cache.source;
      if (root) disposeSource(root);
      if (!abort.signal.aborted) cache.state = 'unavailable';
    }
  }
  function ensureSource(site: WildlifeSite): Cache {
    const key = sourceKey(site), existing = sources.get(key);
    if (existing) return existing;
    const pending: Cache = {state:'loading'};
    sources.set(key,pending);
    pending.pending = load(site,pending);
    return pending;
  }
  return {
    prepare: prepareMaterial ? (site: WildlifeSite) =>
      site.model===RAT_MODEL_ID && !abort.signal.aborted ? ensureSource(site).pending : undefined : undefined,
    add(site: WildlifeSite, mode: 'live' | 'static' = 'live'): WildlifeVisual {
      if (abort.signal.aborted || actors.has(site.id)) throw Error('Wildlife layer not available.');
      const pivot = new Group();
      if (mode === 'live') parent.add(pivot);
      const actor: Actor = {site,mode,pivot};
      actors.set(site.id,actor);
      const cache = ensureSource(site);
      siteSources.set(site.id,cache);
      if (cache.source) install(actor, cache.source);
      return {move:pose=>move(actor,pose),dispose(){
        if (actors.get(site.id)!==actor) return;
        actors.delete(site.id);
        detach(actor);
        pivot.removeFromParent();
      }};
    },
    snapshot() {
      const livePools = [...pools.values()].filter(pool => pool.count > 0);
      return {models:Object.fromEntries([...siteSources.entries()].map(([id,{state}])=>[id,state])),
        rigs:[...actors.values()].flatMap(({site,rig})=>{
          if (!rig) return [];
          const active = !rig.moving && rig.idle ? rig.idle : rig.walk;
          return [{id:site.id,clip:active.getClip().name,time:active.time}];
        }),
        // Overflow cost evidence: static actors share baked pools,
        // so draw calls stay at part count, not actor count.
        statics:{actors:[...actors.values()].filter(a=>a.mode==='static').length,
          pools:livePools.length,
          instances:livePools.reduce((sum,pool)=>sum+pool.count,0),
          drawCalls:livePools.length},
      };
    },
    dispose() {
      abort.abort();
      for (const actor of actors.values()) {
        detach(actor);
        actor.pivot.removeFromParent();
      }
      actors.clear();
      for (const pool of pools.values()) {
        pool.mesh.removeFromParent();
        pool.mesh.dispose();
      }
      pools.clear();
      for (const {source} of sources.values()) if (source) {
        for (const part of source.baked ?? []) part.geometry.dispose();
        disposeSource(source.root);
      }
      sources.clear();
      siteSources.clear();
    },
  };
}
