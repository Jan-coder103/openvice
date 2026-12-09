import { AnimationMixer, Box3, CapsuleGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three/webgpu';
import type { AnimationClip, Object3D, SkinnedMesh } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import type { ResidentMotion, ResidentPose, ResidentVisual } from '../pedestrians/index';

const RESIDENT_MODEL = 'suburban-resident-a9db9c';
const CLIPS = {idle:'Idle',walk:'Walk',run:'Run'} as const;

export function createResidentLayer(parent: Object3D, assets: AssetRegistry) {
  type Art = {root:Object3D; clips:Record<ResidentMotion,AnimationClip>;
    copy:(root:Object3D)=>Object3D; scale:number; bottom:number};
  type VisualPose = ResidentPose & { footY?: number; swimming?: boolean };
  type Instance = {root:Group;fallback:Mesh; externalFallback:boolean; rig?:Object3D; mixer?:AnimationMixer; motion?:ResidentMotion;
    lastTime?:number; pose?:VisualPose};
  const residents = new Map<string,Instance>();
  const abort = new AbortController();
  const geometry = new CapsuleGeometry(.22,1.08,4,8);
  const material = new MeshStandardMaterial({color:'#82756e',roughness:.9});
  let state:'unrequested'|'loading'|'ready'|'unavailable'='unrequested';
  let art:Art|undefined;
  function clearRig(actor:Instance){
    if(actor.rig && actor.mixer){
      actor.mixer.stopAllAction();
      actor.mixer.uncacheRoot(actor.rig);
      disposeSkeletons(actor.rig);
      actor.rig.removeFromParent();
    }
    delete actor.rig; delete actor.mixer; delete actor.motion; delete actor.lastTime;
    actor.fallback.visible=!actor.externalFallback;
  }
  function detach(actor:Instance){
    clearRig(actor);
    actor.root.removeFromParent();
    actor.root.clear();
  }

  function disposeSkeletons(root:Object3D){
    const skeletons=new Set<SkinnedMesh['skeleton']>();
    root.traverse(object=>{
      const mesh=object as SkinnedMesh;
      if(mesh.isSkinnedMesh)skeletons.add(mesh.skeleton);
    });
    for(const skeleton of skeletons)skeleton.dispose();
  }

  function release(root:Object3D){
    disposeSkeletons(root);
    const geometries=new Set<Mesh['geometry']>(), materials=new Set<MeshStandardMaterial>();
    root.traverse(object=>{
      const mesh=object as Mesh;
      if(!mesh.isMesh)return;
      geometries.add(mesh.geometry);
      for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])materials.add(m as MeshStandardMaterial);
    });
    for(const g of geometries)g.dispose();
    for(const m of materials)m.dispose();
  }

  function install(actor:Instance, source:Art){
    const rig=source.copy(source.root);
    rig.scale.multiplyScalar(source.scale);
    rig.position.y-=source.bottom*source.scale;
    // The animation is small and bounded; avoid stale rest-pose skin bounding boxes.
    rig.traverse(object=>{const mesh=object as SkinnedMesh;
      if(mesh.isSkinnedMesh)mesh.frustumCulled=false;
      if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;}});
    actor.root.add(rig);
    actor.rig=rig;
    actor.mixer=new AnimationMixer(rig);
    actor.fallback.visible=false;
    if(actor.pose) move(actor,actor.pose);
  }

  function move(actor:Instance,pose:VisualPose){
    actor.pose=pose;
    // F042 reuses the existing rig in a prone surface pose.
    const offset = pose.swimming ? .85 : 0;
    actor.root.position.set(pose.x - Math.sin(pose.yaw) * offset,pose.footY??.026,
      pose.z - Math.cos(pose.yaw) * offset);
    actor.root.rotation.set(pose.swimming ? Math.PI / 2 : 0, pose.yaw, 0, 'YXZ');
    if(!actor.mixer||!art)return;
    const mixer=actor.mixer;
    if(actor.motion!==pose.motion){
      const action=mixer.clipAction(art.clips[pose.motion]);
      action.reset().play();
      action.time=pose.seconds%art.clips[pose.motion].duration;
      if(actor.motion)mixer.clipAction(art.clips[actor.motion]).crossFadeTo(action,.18,false);
      actor.motion=pose.motion;
    }
    mixer.update(Math.max(0,pose.seconds-(actor.lastTime??pose.seconds)));
    actor.lastTime=pose.seconds;
  }

  async function load(){
    state='loading';
    let root:Object3D|undefined;
    try{
      const [{GLTFLoader},{clone},response]=await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js'),
        fetch(assets.getModelUrl(RESIDENT_MODEL),{signal:abort.signal}),
      ]);
      if(!response.ok)throw Error('Resident art unavailable.');
      const gltf=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
      root=gltf.scene;
      if(abort.signal.aborted){release(root);return;}
      const clips=Object.fromEntries(Object.entries(CLIPS).map(([motion,name])=>
        [motion,gltf.animations.find(clip=>clip.name===name)])) as Record<ResidentMotion,AnimationClip>;
      if(Object.values(clips).some(clip=>!clip||clip.duration<=0))throw Error('Resident gait unavailable.');
      const box=new Box3().setFromObject(root), size=box.getSize(new Vector3());
      if(!Number.isFinite(size.y)||size.y<=0)throw Error('Invalid resident bounds.');
      art={root,copy:clone,clips,scale:1.75/size.y,bottom:box.min.y};
      for(const actor of residents.values())install(actor,art);
      state='ready';
    }catch{
      for(const actor of residents.values())clearRig(actor);
      art=undefined;
      if(root)release(root);
      if(!abort.signal.aborted)state='unavailable';
    }
  }

  return {
    add(id:string, externalFallback=false): ResidentVisual & { move(pose: VisualPose): void;
      setVisible(visible: boolean): void; state(): string; } {
      const root=new Group(), fallback=new Mesh(geometry,material);
      fallback.position.y=.76;
      fallback.castShadow=fallback.receiveShadow=true;
      fallback.visible=!externalFallback;
      root.add(fallback); parent.add(root);
      const actor:Instance={root,fallback,externalFallback};
      residents.set(id,actor);
      if(art)install(actor,art);
      else if(state==='unrequested')void load();
      return {move:pose=>move(actor,pose),setVisible:visible=>{root.visible=visible;},
        state:()=>actor.rig?'ready':state,dispose(){
        if(!residents.delete(id))return;
        detach(actor);
      }};
    },
    snapshot:()=>({state,rigs:[...residents.values()].filter(a=>!a.externalFallback && a.rig).length,
      fallbacks:[...residents.values()].filter(a=>a.fallback.visible).length}),
    dispose(){
      abort.abort();
      for(const actor of residents.values())detach(actor);
      residents.clear();
      if(art)release(art.root);
      art=undefined;
      geometry.dispose();material.dispose();
    },
  };
}
