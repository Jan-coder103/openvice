import { AnimationMixer, Box3, Group } from 'three/webgpu';
import type { AnimationAction, AnimationClip, Mesh, Object3D, SkinnedMesh } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import { RAT_MODEL_ID } from '../wildlife/index.ts';
import { prepareDetachedMaterial, type PrepareMaterial } from './material-warmup.ts';
import { sampleResidentReaction } from './resident-reaction.ts';
import type { WildlifePose, WildlifeSite, WildlifeVisual } from '../wildlife/index';

type State = 'loading' | 'ready' | 'unavailable';
type Source = { root: Object3D; idle: AnimationClip | undefined; walk: AnimationClip; bottom: number; clone: (source: Object3D)=>Object3D };
type Rig = { root: Object3D; mixer: AnimationMixer; idle: AnimationAction | undefined; walk: AnimationAction; moving?: boolean; time?: number };
type Actor = { site: WildlifeSite; pivot: Group; pose?: WildlifePose; rig?: Rig };
type Cache = { state: State; source?: Source; pending?: Promise<void> };
// The old reference shared only the two authored rats. Automatic preparation
// shares immutable sources by model+clip while keeping each rig independent.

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
  const sourceKey = (site: WildlifeSite) => prepareAll || site.model===RAT_MODEL_ID ? `${site.model}:${site.clip}` : site.id;
  const sources = new Map<string,Cache>();
  const siteSources = new Map<string,Cache>();
  const actors = new Map<WildlifeSite['id'],Actor>();
  function move(actor: Actor, pose: WildlifePose): void {
    actor.pose = pose;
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
    if (!actor.rig) return;
    const {root,mixer} = actor.rig;
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    disposeSkeletons(root);
    root.removeFromParent();
    delete actor.rig;
  }
  function install(actor: Actor, source: Source): void {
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
    add(site: WildlifeSite, _mode: 'live' | 'static' = 'live'): WildlifeVisual {
      if (abort.signal.aborted || actors.has(site.id)) throw Error('Wildlife layer not available.');
      const pivot = new Group();
      parent.add(pivot);
      const actor: Actor = {site,pivot};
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
      return {models:Object.fromEntries([...siteSources.entries()].map(([id,{state}])=>[id,state])),
        rigs:[...actors.values()].flatMap(({site,rig})=>{
          if (!rig) return [];
          const active = !rig.moving && rig.idle ? rig.idle : rig.walk;
          return [{id:site.id,clip:active.getClip().name,time:active.time}];
        }),
      };
    },
    dispose() {
      abort.abort();
      for (const actor of actors.values()) {
        detach(actor);
        actor.pivot.removeFromParent();
      }
      actors.clear();
      for (const {source} of sources.values()) if (source) disposeSource(source.root);
      sources.clear();
      siteSources.clear();
    },
  };
}
