import { AnimationMixer, CanvasTexture, Sprite, SpriteMaterial, Box3, BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three/webgpu';
import type { AnimationClip, Bone, Object3D, SkinnedMesh } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import { prepareDetachedMaterial, type PrepareMaterial } from './material-warmup.ts';
import type { ResidentMotion, ResidentPose, ResidentStreetPose, ResidentVisual } from '../pedestrians/index';

import { combineResidentGeometry } from './resident-geometry.ts';
import { chooseNpcDetail, RESIDENT_MODELS } from './resident-detail.ts';
import type { NpcDetail, ResidentDetail, ResidentFocus } from './resident-detail.ts';
import { reactionCapsuleLift, sampleResidentReaction } from './resident-reaction.ts';
import type { ReactionArtPose, ResidentReaction } from './resident-reaction.ts';
import { getTransferArtPose } from './transfer-art.ts';
import type { ResidentTransferPose } from './transfer-art.ts';
export type { ResidentTransferPose } from './transfer-art.ts';

const TRANSFER_BONES = ['Spine', 'Spine1', 'Neck', 'LeftArm', 'RightArm', 'LeftForeArm',
  'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'] as const;
type TransferBone = typeof TRANSFER_BONES[number];
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

const CLIPS = {idle:'Idle',walk:'Walk',run:'Run'} as const;

export function createResidentLayer(parent: Object3D, assets: AssetRegistry, registerBounds?: (rig: Object3D, source: Object3D) => void, options: { focus?: () => ResidentFocus; fixedNpcDetail?: NpcDetail; prepareMaterial?: PrepareMaterial } = {}) {
  type Art = {root:Object3D; clips:Record<ResidentMotion,AnimationClip>;
    copy:(root:Object3D)=>Object3D; scale:number; bottom:number; skin?:SkinnedMesh; detail:ResidentDetail};
  type VisualPose = ResidentPose & ResidentStreetPose & { footY?: number; swimming?: boolean; riding?: { readonly lean: number }; transfer?: ResidentTransferPose; reaction?: ResidentReaction; benchPose?: number };
  type Instance = {root:Group;fallback:Mesh; externalFallback:boolean; walkTimeScale: number; rig?:Object3D; skin?:SkinnedMesh; source?:Art; detail?:ResidentDetail; mixer?:AnimationMixer; motion?:ResidentMotion;
    phone?: Mesh; bubble?: Sprite; lastTime?:number; pose?:VisualPose; cup?:Mesh; transferBones?: Partial<Record<TransferBone, Bone>>;
    unposed?: Partial<Record<TransferBone, Quaternion>>; overlayApplied?: boolean};
  const rotation = new Quaternion();
  const residents = new Map<string,Instance>();
  const abort = new AbortController();
  const geometry = new CapsuleGeometry(.22,1.08,4,8);
  const material = new MeshStandardMaterial({color:'#82756e',roughness:.9});
  let phoneArt: {geometry: BoxGeometry; material: MeshStandardMaterial} | undefined;
  let speechArt: {texture: CanvasTexture; material: SpriteMaterial} | undefined;
  const handPoint = new Vector3();
  function streetArt(actor: Instance, pose: VisualPose) {
    if(pose.scold && !actor.bubble){
      if(!speechArt){
        const canvas=document.createElement('canvas');
        canvas.width=384;canvas.height=112;
        const ctx=canvas.getContext('2d');
        if(ctx){
          ctx.fillStyle='#19252a';ctx.beginPath();ctx.roundRect(2,2,380,86,22);ctx.fill();
          ctx.beginPath();ctx.moveTo(170,82);ctx.lineTo(198,107);ctx.lineTo(222,82);ctx.fill();
          ctx.fillStyle='#fff5db';ctx.font='bold 39px sans-serif';ctx.textAlign='center';
          ctx.textBaseline='middle';ctx.fillText('Watch it!',192,46);
          const texture=new CanvasTexture(canvas);
          speechArt={texture,material:new SpriteMaterial({map:texture,depthWrite:false,toneMapped:false})};
        }
      }
      if(speechArt){
        actor.bubble=new Sprite(speechArt.material);
        actor.bubble.scale.set(2.85,.83,1);
        actor.bubble.position.y=2.22;
        actor.root.add(actor.bubble);
      }
    }
    if(actor.bubble)actor.bubble.visible=Boolean(pose.scold);
    if(pose.phoneRaise!==undefined && !actor.phone){
      phoneArt??={geometry:new BoxGeometry(.085,.15,.025),material:new MeshStandardMaterial({color:'#3c879f',roughness:.65})};
      actor.phone=new Mesh(phoneArt.geometry,phoneArt.material);
      actor.root.add(actor.phone);
    }
    if(actor.phone){
      const raise=pose.phoneRaise??0;
      actor.phone.visible=pose.phoneRaise!==undefined;
      const hand=actor.rig?.getObjectByName('RightHand');
      if(hand && actor.phone.visible){
        hand.getWorldPosition(handPoint);
        actor.phone.position.copy(actor.root.worldToLocal(handPoint));
        actor.phone.position.y+=.05;
      }else actor.phone.position.set(-.23, .95+.62*raise, .17);
      actor.phone.rotation.x=-.3*(1-raise);
    }
  }
  let cupArt: { geometry: CylinderGeometry; material: MeshStandardMaterial } | undefined;
  let apron: { geometry: BoxGeometry; material: MeshStandardMaterial } | undefined;
  let uniformArt: {cap:CylinderGeometry; brim:BoxGeometry; badge:BoxGeometry; navy:MeshStandardMaterial; silver:MeshStandardMaterial}|undefined;
  function officerUniform(root:Group){
    const kit=uniformArt??={cap:new CylinderGeometry(.145,.153,.09,12),
      brim:new BoxGeometry(.25,.025,.17),badge:new BoxGeometry(.12,.12,.02),
      navy:new MeshStandardMaterial({color:'#162d51',roughness:.71}),
      silver:new MeshStandardMaterial({color:'#9dd7f6',roughness:.43})};
    const cap=new Mesh(kit.cap,kit.navy), brim=new Mesh(kit.brim,kit.navy), badge=new Mesh(kit.badge,kit.silver);
    cap.position.y=1.727;brim.position.set(0,1.694,.14);badge.position.set(-.12,1.29,.19);
    root.add(cap,brim,badge);
  }
  type State = 'unrequested' | 'loading' | 'ready' | 'unavailable';
  const states: Record<ResidentDetail, State> = { player:'unrequested', near:'unrequested', far:'unrequested' };
  const art: Partial<Record<ResidentDetail, Art>> = {};
  let canSwap = false;
  function actorState(actor: Instance): State {
    if(actor.rig) return 'ready';
    return actor.externalFallback ? states.player : npcState();
  }
  function npcState(): State {
    if(options.fixedNpcDetail) return states[options.fixedNpcDetail];
    const pair = [states.near,states.far];
    if(pair.includes('ready')) return 'ready';
    if(pair.includes('loading')) return 'loading';
    return pair.every(state=>state==='unavailable') ? 'unavailable' : 'unrequested';
  }
  function targetDetail(actor: Instance): ResidentDetail {
    if(actor.externalFallback) return 'player';
    if(options.fixedNpcDetail) return options.fixedNpcDetail;
    return actor.pose && options.focus ? chooseNpcDetail(actor.pose, options.focus(),
      actor.detail==='player' ? undefined : actor.detail) : 'near';
  }
  function selectGeometry(actor: Instance) {
    const target = targetDetail(actor);
    if(actor.detail===target) return;
    if(!actor.rig) {
      const fallback = target==='player' || options.fixedNpcDetail ? undefined : art[target==='near' ? 'far' : 'near'];
      const source = art[target] ?? fallback;
      if(source) install(actor,source);
      return;
    }
    const source = art[target];
    if(!canSwap || !source?.skin || !actor.skin) return;
    // Keep the live skeleton, clip phase and attachments. Only immutable geometry changes.
    actor.skin.geometry=source.skin.geometry;
    actor.skin.userData.traceAssetId=RESIDENT_MODELS[target];
    registerBounds?.(actor.rig,source.root);
    actor.detail=target;
  }
  function clearRig(actor:Instance){
    if(actor.rig && actor.mixer){
      actor.mixer.stopAllAction();
      actor.mixer.uncacheRoot(actor.rig);
      disposeSkeletons(actor.rig);
      actor.rig.removeFromParent();
    }
    delete actor.rig; delete actor.skin; delete actor.source; delete actor.detail; delete actor.mixer; delete actor.motion; delete actor.lastTime;
    delete actor.transferBones; delete actor.unposed; delete actor.overlayApplied;
    actor.fallback.visible=!actor.externalFallback;
  }
  function detach(actor:Instance){
    actor.cup?.removeFromParent();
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
      if(mesh.isSkinnedMesh){mesh.frustumCulled=false;actor.skin=mesh;}
      if(mesh.isMesh){
        mesh.userData.traceAssetId=RESIDENT_MODELS[source.detail];
        mesh.userData.traceSubjectId=actor.root.userData.traceSubjectId;
        mesh.castShadow=true;mesh.receiveShadow=true;
      }});
    actor.root.add(rig);
    registerBounds?.(rig, source.root);
    actor.rig=rig;
    actor.source=source; actor.detail=source.detail;
    actor.mixer=new AnimationMixer(rig);
    actor.transferBones={};
    actor.unposed={};
    for(const name of TRANSFER_BONES){
      const bone=rig.getObjectByName(name) as Bone | undefined;
      if(!bone?.isBone)continue;
      actor.transferBones[name]=bone;
      actor.unposed[name]=new Quaternion();
    }
    actor.fallback.visible=false;
    if(actor.cup) {
      const hand = rig.getObjectByName('RightHand');
      if (hand) { hand.add(actor.cup); actor.cup.position.set(0, .08, 0); }
    }
    if(actor.pose) move(actor,actor.pose,false);
  }

  function restoreOverlay(actor:Instance){
    if(!actor.overlayApplied)return;
    for(const name of TRANSFER_BONES){
      const base=actor.unposed?.[name];
      if(base)actor.transferBones?.[name]?.quaternion.copy(base);
    }
    actor.overlayApplied=false;
  }

  function overlay(actor:Instance){
    const bones=actor.transferBones;
    if(!bones)return () => {};

    for(const name of TRANSFER_BONES){
      const bone=bones[name];
      if(bone)actor.unposed?.[name]?.copy(bone.quaternion);
    }
    actor.overlayApplied=true;
    return (name:TransferBone, axis:Vector3, radians:number) =>
      bones[name]?.quaternion.premultiply(rotation.setFromAxisAngle(axis,radians));
  }

  function applyTransfer(actor:Instance, transfer:ResidentTransferPose){
    const {reach,duck,bend,lean}=getTransferArtPose(transfer);
    const turn=overlay(actor);
    // The catalog rig faces +Z; at rest the limbs' local axes align with the torso.
    turn('Spine',X,lean*.68);
    turn('Spine1',X,lean*.52);
    turn('Neck',X,.15*duck);
    turn('RightArm',Y,.58*reach);
    turn('RightArm',Z,.23*reach);
    turn('LeftArm',Y,-.28*reach);
    turn('LeftForeArm',Y,-.4*reach);
    turn('RightForeArm',Y,.57*reach);
    turn('LeftUpLeg',X,-.94*bend-.22*duck);
    turn('RightUpLeg',X,-.86*bend+.18*duck);
    turn('LeftLeg',X,1.06*bend+.22*duck);
    turn('RightLeg',X,1.1*bend+.14*duck);
  }

  function applyReaction(actor:Instance, {brace,crouch}:ReactionArtPose){
    const turn=overlay(actor);
    turn('Spine',X,.28*crouch);
    turn('Spine1',X,.13*crouch);
    turn('Neck',X,-.22*brace);
    turn('LeftArm',X,-1.03*brace);
    turn('RightArm',X,-.83*brace);
    turn('LeftArm',Z,-.15*brace);
    turn('RightArm',Z,.23*brace);
    turn('LeftForeArm',Y,-.44*brace);
    turn('RightForeArm',Y,.38*brace);
    turn('LeftUpLeg',X,-.91*crouch);
    turn('RightUpLeg',X,-.67*crouch);
    turn('LeftLeg',X,1.10*crouch);
    turn('RightLeg',X,.88*crouch);
  }

  const armAxis = new Vector3(), upperDirection = new Vector3(), foreDirection = new Vector3();
  const armInverse = new Quaternion();
  function applySwim(actor:Instance, seconds:number){
    const bones=actor.transferBones;
    if(!bones)return;
    const turn=overlay(actor);
    const phase=seconds * (2*Math.PI/1.3);
    turn('Spine1',Y,.10*Math.sin(phase));
    turn('Neck',X,-.14);
    for(const side of ['Left','Right'] as const){
      const sign=side==='Left'?1:-1;
      const stroke=phase+(side==='Left'?0:Math.PI);
      const depth=Math.sin(stroke);
      // The rig's +Y points ahead when prone, while +Z points into the water.
      // Sweep below the surface on the pull and above it with a bent elbow on recovery.
      const elbow=stroke+(depth<0?.30-.54*depth:.30);
      const upper=bones[`${side}Arm`], fore=bones[`${side}ForeArm`];
      if(!upper||!fore)continue;
      armAxis.set(sign,0,0);
      upperDirection.set(sign*.34,Math.cos(stroke),.76*depth).normalize();
      foreDirection.set(sign*.17,Math.cos(elbow),.76*Math.sin(elbow)).normalize();
      upper.quaternion.setFromUnitVectors(armAxis,upperDirection);
      foreDirection.applyQuaternion(armInverse.copy(upper.quaternion).invert());
      fore.quaternion.setFromUnitVectors(armAxis,foreDirection);
    }
  }

  function move(actor:Instance,pose:VisualPose,updateGeometry=true){
    actor.pose=pose;
    if(updateGeometry && !actor.externalFallback && !options.fixedNpcDetail && actor.rig) {
      selectGeometry(actor);
    }
    if (pose.retailDrink && !actor.cup) {
      cupArt ??= { geometry: new CylinderGeometry(.064, .045, .12, 8),
        material: new MeshStandardMaterial({ color: '#fcf2d2', roughness: .8 }) };
      actor.cup = new Mesh(cupArt.geometry, cupArt.material);
      const hand = actor.rig?.getObjectByName('RightHand');
      if (hand) { hand.add(actor.cup); actor.cup.position.set(0, .08, 0); }
      else { actor.root.add(actor.cup); actor.cup.position.set(-.23, .97, .19); }
    }
    if (actor.cup) actor.cup.visible = Boolean(pose.retailDrink);
    // Use the same root pose for the rig and its unskinned fallback.
    const reaction = !actor.externalFallback && pose.reaction ? sampleResidentReaction(pose.reaction) : undefined;
    const lift = reaction ? (actor.rig ? reaction.lift : reactionCapsuleLift(reaction.pitch)) : 0;
    const offset = reaction?.offset ?? (pose.swimming ? .85 : 0);
    const seat = !actor.rig ? 0 : pose.ambientPose === 'picnic' ? -.69
      : pose.benchPose ? -.37 * pose.benchPose : pose.shopPose === 'sit' ? -.37 : 0;
    actor.root.position.set(pose.x - Math.sin(pose.yaw) * offset,(pose.footY??.032) + lift + seat,
      pose.z - Math.cos(pose.yaw) * offset);
    if (pose.ambientScale !== undefined) actor.root.scale.setScalar(pose.ambientScale);
    actor.root.rotation.set(reaction?.pitch ?? (pose.swimming ? Math.PI / 2 : 0), pose.yaw, pose.riding?.lean ?? 0, 'YXZ');
    const clips=actor.source?.clips;
    if(!actor.mixer||!clips){streetArt(actor,pose);return;}
    // Restore the clip pose before each sample, including interrupted overlays.
    // Repeated renders at the same timestamp therefore cannot accumulate bone rotations.
    restoreOverlay(actor);
    const mixer=actor.mixer;
    const motion= reaction ? 'idle' : pose.motion;
    if(actor.motion!==motion){
      const action=mixer.clipAction(clips[motion]);
      // Player-only cadence correction; NPCs and the sprint clip keep stock timing.
      const speed = motion === 'walk' ? actor.walkTimeScale : 1;
      action.reset().setEffectiveTimeScale(speed).play();
      action.time=(pose.seconds*speed)%clips[motion].duration;
      if(actor.motion)mixer.clipAction(clips[actor.motion]).crossFadeTo(action,.18,false);
      actor.motion=motion;
    }
    mixer.update(Math.max(0,pose.seconds-(actor.lastTime??pose.seconds)));
    actor.lastTime=pose.seconds;
    if(reaction)applyReaction(actor,reaction);
    else if(pose.transfer)applyTransfer(actor,pose.transfer);
    else if(pose.swimming)applySwim(actor,pose.seconds);
    else if(pose.phoneRaise!==undefined){
      const amount=pose.phoneRaise;
      const turn=overlay(actor);
      turn('Spine',X,.06*amount);
      turn('Neck',X,-.12*amount);
      turn('RightArm',X,-1.05*amount);
      turn('RightForeArm',Y,-1.12*amount);
    }
    else if (pose.fishingLift !== undefined) {
      const turn = overlay(actor);
      turn('Spine', X, -.15 * pose.fishingLift);
      turn('RightArm', X, -.52 - .8 * pose.fishingLift);
      turn('RightForeArm', Y, -.65);
      turn('LeftArm', X, -.37 - .35 * pose.fishingLift);
      turn('LeftForeArm', Y, .58);
    }
    else if (pose.eventBend) {
      const bend = pose.eventBend;
      const turn = overlay(actor);
      turn('Spine', X, bend * .62);
      turn('Spine1', X, bend * .27);
      turn('RightArm', X, -bend * .45);
      turn('RightForeArm', Y, -bend * .4);
    }
    else if (pose.ambientPose) {
      const turn = overlay(actor);
      if (pose.ambientPose === 'keys') {
        const tap = Math.sin(pose.seconds * 13);
        turn('Spine', X, .16);
        turn('LeftArm', X, -.63 + .12 * tap); turn('RightArm', X, -.63 - .12 * tap);
        turn('LeftForeArm', Y, .58); turn('RightForeArm', Y, -.58);
      } else if (pose.ambientPose === 'picnic') {
        turn('LeftUpLeg', X, -1.36); turn('RightUpLeg', X, -1.36);
        turn('LeftUpLeg', Z, -.50); turn('RightUpLeg', Z, .50);
        turn('LeftLeg', X, 1.6); turn('RightLeg', X, 1.6);
      } else {
        const bend = .27 + Math.sin(pose.seconds * Math.PI * 2.5) * .20;
        turn('LeftUpLeg', X, -bend); turn('RightUpLeg', X, -bend);
        turn('LeftLeg', X, bend * 1.6); turn('RightLeg', X, bend * 1.6);
        turn('LeftArm', X, -bend); turn('RightArm', X, -bend);
      }
    }
    else if (pose.benchPose) {
      // Bench sitting: thighs forward, shins down, hands resting toward
      // the knees, a slight lean back against the backrest. The amount
      // blends the sit/stand transition; the root drop above matches it.
      const amount = pose.benchPose;
      const turn = overlay(actor);
      turn('Spine', X, -.06 * amount);
      turn('Neck', X, .04 * amount);
      turn('LeftUpLeg', X, -1.32 * amount); turn('RightUpLeg', X, -1.32 * amount);
      turn('LeftUpLeg', Z, -.07 * amount); turn('RightUpLeg', Z, .07 * amount);
      turn('LeftLeg', X, 1.35 * amount); turn('RightLeg', X, 1.35 * amount);
      turn('LeftArm', X, -.42 * amount); turn('RightArm', X, -.42 * amount);
      turn('LeftForeArm', Y, .38 * amount); turn('RightForeArm', Y, -.38 * amount);
    }
    else if (pose.shopPose || pose.retailDrink) {
      const turn = overlay(actor);
      if (pose.shopPose === 'sit') {
        turn('Spine', X, .1);
        turn('LeftUpLeg', X, -1.32); turn('RightUpLeg', X, -1.32);
        turn('LeftLeg', X, 1.35); turn('RightLeg', X, 1.35);
        turn('RightArm', X, -.55 - .24 * Math.max(0, Math.sin(pose.seconds * 1.6)));
        turn('RightForeArm', Y, -.65);
      } else {
        const reach = .5 + .13 * Math.sin(pose.seconds * 4);
        turn('RightArm', X, -reach);
        turn('RightForeArm', Y, -.65);
      }
    }
    else if(pose.riding){
      const turn=overlay(actor);
      turn('Spine',X,.28); turn('Spine1',X,.18);
      turn('LeftUpLeg',X,-1.05); turn('RightUpLeg',X,-1.05);
      turn('LeftUpLeg',Z,-.18); turn('RightUpLeg',Z,.18);
      turn('LeftLeg',X,1.35); turn('RightLeg',X,1.35);
      turn('LeftArm',X,-.85); turn('RightArm',X,-.85);
      turn('LeftForeArm',Y,-.4); turn('RightForeArm',Y,.4);
    }
    if(pose.scold || pose.phoneRaise!==undefined || actor.bubble || actor.phone)streetArt(actor,pose);
  }

  function compatibleGeometry(a: Art | undefined, b: Art | undefined): boolean {
    const near=a?.skin, far=b?.skin;
    if(!a || !b || !near || !far || !near.bindMatrix.equals(far.bindMatrix) ||
       Math.abs(a.bottom-b.bottom)>1e-6 || Math.abs(a.scale-b.scale)>1e-6 ||
       near.skeleton.bones.length!==far.skeleton.bones.length) return false;
    return near.skeleton.bones.every((bone,i)=>bone.name===far.skeleton.bones[i]?.name &&
      bone.parent?.name===far.skeleton.bones[i]?.parent?.name &&
      near.skeleton.boneInverses[i]?.equals(far.skeleton.boneInverses[i]!));
  }

  async function load(detail: ResidentDetail){
    if(states[detail]!=='unrequested') return;
    states[detail]='loading';
    let root:Object3D|undefined;
    try{
      const [{GLTFLoader},{clone},response]=await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js'),
        fetch(assets.getModelUrl(RESIDENT_MODELS[detail]),{signal:abort.signal}),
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
      const combined=combineResidentGeometry(root,gltf.animations);
      if(!combined && detail!=='player')throw Error('NPC detail asset is missing a compatible skin.');
      if (options.prepareMaterial) {
        root.traverse(object=>{const mesh=object as SkinnedMesh;
          if(mesh.isMesh){if(mesh.isSkinnedMesh)mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
            mesh.userData.traceAssetId=RESIDENT_MODELS[detail];}});
        await prepareDetachedMaterial(options.prepareMaterial,RESIDENT_MODELS[detail],root);
        if(abort.signal.aborted){release(root);return;}
      }
      const body=root.getObjectByName('body') as SkinnedMesh | undefined;
      art[detail]={root,copy:clone,clips,scale:1.75/size.y,bottom:box.min.y,detail,
        ...(body?.isSkinnedMesh ? { skin:body } : {})};
      states[detail]='ready';
    }catch{
      if(root)release(root);
      if(!abort.signal.aborted)states[detail]='unavailable';
      return;
    }
    canSwap=compatibleGeometry(art.near,art.far);
    for(const actor of residents.values()) {
      if(actor.externalFallback===(detail==='player')) selectGeometry(actor);
    }
  }

  return {
    add(id:string, externalFallback=false, uniform?:'police' | 'retail', walkTimeScale = 1): ResidentVisual & { move(pose: VisualPose): void;
      setVisible(visible: boolean): void; state(): string; } {
      const root=new Group(), fallback=new Mesh(geometry,material);
      root.userData.traceSubjectId=id;
      fallback.userData.traceSubjectId=`resident-fallback:${id}`;
      if(uniform==='police')officerUniform(root);
      fallback.position.y=.76;
      fallback.castShadow=fallback.receiveShadow=true;
      fallback.visible=!externalFallback;
      root.add(fallback); parent.add(root);
      const actor:Instance={root,fallback,externalFallback,walkTimeScale};
      residents.set(id,actor);
      if(externalFallback) void load('player');
      else if(options.fixedNpcDetail) void load(options.fixedNpcDetail);
      else { void load('near'); void load('far'); }
      selectGeometry(actor);
      if (uniform === 'retail') {
        apron ??= { geometry: new BoxGeometry(.36, .51, .045),
          material: new MeshStandardMaterial({ color: '#427a6c', roughness: .88 }) };
        const cloth = new Mesh(apron.geometry, apron.material);
        cloth.position.set(0, 1.03, .14);
        root.add(cloth);
      }
      return {move:pose=>move(actor,pose),setVisible:visible=>{root.visible=visible;},
        state:()=>actorState(actor),dispose(){
        if(!residents.delete(id))return;
        detach(actor);
      }};
    },
    snapshot:()=>{
      let near=0,far=0,fallbacks=0;
      for(const actor of residents.values()) {
        if(actor.detail==='near') near++;
        if(actor.detail==='far') far++;
        if(actor.fallback.visible) fallbacks++;
      }
      return {state:npcState(),near,far,rigs:near+far,fallbacks};
    },
    dispose(){
      phoneArt?.geometry.dispose(); phoneArt?.material.dispose();
      speechArt?.texture.dispose(); speechArt?.material.dispose();
      apron?.geometry.dispose(); apron?.material.dispose();
      cupArt?.geometry.dispose(); cupArt?.material.dispose();
      abort.abort();
      for(const actor of residents.values())detach(actor);
      residents.clear();
      for(const source of Object.values(art)) release(source.root);
      for(const detail of ['player','near','far'] as const) delete art[detail];
      geometry.dispose();material.dispose();
      if(uniformArt) for(const resource of Object.values(uniformArt))resource.dispose();
    },
  };
}
