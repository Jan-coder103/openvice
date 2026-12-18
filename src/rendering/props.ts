import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three/webgpu';
import type { Material, Object3D, Object3DEventMap } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import type { PropDefinition } from '../props/index';
import type { PhysicsPose } from '../core/index';
import type { PrepareMaterial } from './material-warmup.ts';

export const STREET_LAMP_MODEL = 'cobra-head-street-light-3e25b8';

function releaseArt(object: Object3D): void {
  const layouts = new Set<Mesh['geometry']>();
  const materials = new Set<Material>();
  object.traverse(o => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    layouts.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  layouts.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

async function loadProp(assets: AssetRegistry, id: PropDefinition['model'], signal: AbortSignal) {
  const [{ GLTFLoader }, response] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'), fetch(assets.getModelUrl(id), { signal }),
  ]);
  if (!response.ok) throw new Error('Prop model unavailable.');
  return (await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')).scene;
}

/** One template for the fixed street lamp. Clones borrow its geometry/materials. */
export function createStreetLampArt(assets: AssetRegistry, prepare?: PrepareMaterial) {
  const controller = new AbortController();
  let art: Object3D | undefined;
  let loading: Promise<Object3D | undefined> | undefined;
  return {
    async clone() {
      if (controller.signal.aborted) return;
      loading ??= (async () => {
        try {
          const loaded = await loadProp(assets, STREET_LAMP_MODEL, controller.signal);
          if (controller.signal.aborted) { releaseArt(loaded); return; }
          art = loaded;
          loaded.traverse(object => {
            const mesh = object as Mesh;
            if (!mesh.isMesh) return;
            mesh.userData.traceAssetId = STREET_LAMP_MODEL;
            mesh.userData.traceSubjectId = 'street-light';
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.frustumCulled = false; // Detached template is normally outside the view.
          });
          await prepare?.(STREET_LAMP_MODEL, loaded);
          return loaded;
        } catch { return undefined; }
      })();
      const source = await loading;
      return controller.signal.aborted ? undefined : source?.clone(true);
    },
    dispose() {
      controller.abort();
      if (art) { releaseArt(art); art = undefined; }
    },
  };
}

/** Actor-owned fallback and fitted registered art share the complete rigid pose. */
export function createPropVisual(parent: Object3D, assets: AssetRegistry, definition: PropDefinition, streetLamp?: ReturnType<typeof createStreetLampArt>) {
  const root=new Group(); parent.add(root);
  const h=definition.collider.halfExtents, c=definition.collider.center;
  const geometry=new BoxGeometry(h[0]*2,h[1]*2,h[2]*2), material=new MeshStandardMaterial({color:'#c6bda5'});
  const fallback=new Mesh(geometry,material); fallback.position.set(...c);
  fallback.userData.traceSubjectId=`prop-fallback:${definition.id}`;
  fallback.castShadow=fallback.receiveShadow=true; root.add(fallback);
  let disposed=false, model: Object3D | undefined, state='loading';
  const abort=new AbortController();
  const shared = definition.model === STREET_LAMP_MODEL && streetLamp !== undefined;
  const release = (object: Object3D) => {
    if (!shared) { releaseArt(object); return; }
    // r187 RenderObject listens for object disposal. Release the clone's GPU
    // bookkeeping without disposing the geometry/materials shared by other lamps.
    object.traverse(o => {
      const mesh = o as Mesh<Mesh['geometry'], Mesh['material'], Object3DEventMap & { dispose: object }>;
      if (mesh.isMesh) mesh.dispatchEvent({ type: 'dispose' });
    });
  };
  void (async()=>{
    try {
      const loaded = shared ? await streetLamp.clone() : await loadProp(assets, definition.model, abort.signal);
      if (!loaded) throw Error('Prop model unavailable.');
      if (disposed) { release(loaded); return; }
      model = loaded;
      const bounds=new Box3().setFromObject(model), size=bounds.getSize(new Vector3());
      if (![size.x,size.y,size.z].every(n=>Number.isFinite(n)&&n>0)) throw new Error('Invalid prop geometry.');
      // F033 proxies deliberately omit light arms and fence openings. Fit height
      // with proportional detail, fit fence width, then align its base/center.
      const scale=h[1]*2/size.y;
      model.scale.set(scale,scale,scale);
      if(definition.id.includes('fence')) model.scale.x=h[0]*2/size.x;
      const center=bounds.getCenter(new Vector3());
      model.position.set(c[0]-center.x*model.scale.x,c[1]-h[1]-bounds.min.y*scale,c[2]-center.z*scale);
      if(definition.id.includes('light')) { model.position.x=c[0]; model.position.z=c[2]; }
      model.traverse(o=>{const mesh=o as Mesh;if(mesh.isMesh){
        mesh.userData.traceAssetId=definition.model;mesh.userData.traceSubjectId=definition.id;
        mesh.castShadow=true;mesh.receiveShadow=true;
        if (shared) mesh.frustumCulled = true;
      }});
      root.add(model); fallback.visible=false; state='ready';
    } catch { if(model) { release(model); model.removeFromParent(); model=undefined; } state='unavailable'; }
  })();
  return { update(pose:PhysicsPose) { root.position.copy(pose.position); root.quaternion.copy(pose.rotation); },
    state:()=>state,
    dispose() { if(disposed)return;disposed=true;abort.abort();root.removeFromParent();geometry.dispose();material.dispose();if(model)release(model);root.clear(); },
  };
}
