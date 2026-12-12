import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import type { PropDefinition } from '../props/index';
import type { PhysicsPose } from '../core/index';

/** Actor-owned fallback and fitted registered art share the complete rigid pose. */
export function createPropVisual(parent: Object3D, assets: AssetRegistry, definition: PropDefinition) {
  const root=new Group(); parent.add(root);
  const h=definition.collider.halfExtents, c=definition.collider.center;
  const geometry=new BoxGeometry(h[0]*2,h[1]*2,h[2]*2), material=new MeshStandardMaterial({color:'#c6bda5'});
  const fallback=new Mesh(geometry,material); fallback.position.set(...c);
  fallback.userData.traceSubjectId=`prop-fallback:${definition.id}`;
  fallback.castShadow=fallback.receiveShadow=true; root.add(fallback);
  let disposed=false, model: Object3D | undefined, state='loading';
  const abort=new AbortController();
  const release=(object:Object3D) => object.traverse(o=>{
    const mesh=o as Mesh;
    if(mesh.isMesh) { mesh.geometry.dispose(); for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]) m.dispose(); }
  });
  void (async()=>{
    try {
      const [{GLTFLoader},response]=await Promise.all([import('three/addons/loaders/GLTFLoader.js'),fetch(assets.getModelUrl(definition.model),{signal:abort.signal})]);
      if(!response.ok) throw new Error('Prop model unavailable.');
      const result=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
      if(disposed) { release(result.scene); return; }
      model=result.scene;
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
      }});
      root.add(model); fallback.visible=false; state='ready';
    } catch { if(model) { release(model); model.removeFromParent(); model=undefined; } state='unavailable'; }
  })();
  return { update(pose:PhysicsPose) { root.position.copy(pose.position); root.quaternion.copy(pose.rotation); },
    state:()=>state,
    dispose() { if(disposed)return;disposed=true;abort.abort();root.removeFromParent();geometry.dispose();material.dispose();if(model)release(model);root.clear(); },
  };
}
