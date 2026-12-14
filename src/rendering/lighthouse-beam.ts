import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DataTexture, DoubleSide,
  Group, LinearFilter, Mesh, MeshBasicMaterial, RGBAFormat, SphereGeometry,
} from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { QualityTier } from '../quality/index.ts';
import { LIGHTHOUSE } from '../world/lighthouse.ts';
import type { Point } from '../world/island.ts';

const range = 39;
const turnSeconds = 16;
export function lighthouseBeamState(seconds: number, nightFactor: number, tier: QualityTier, focus: Point) {
  const offset = (seconds % turnSeconds + turnSeconds) % turnSeconds;
  const yaw = offset * Math.PI * 2 / turnSeconds + 1.15;
  const distance = Math.hypot(LIGHTHOUSE.center.x-focus.x,LIGHTHOUSE.center.z-focus.z);
  const opacity = Math.max(0,Math.min(1,nightFactor)) * Math.max(0,Math.min(1,(82-distance)/16));
  return { yaw, opacity, length: range * (tier === 'low' ? .74 : 1), visible: opacity > .01 };
}

function beamMask(): DataTexture {
  const size=48, rgba=new Uint8Array(size*size*4);
  for(let row=0;row<size;row++) for(let col=0;col<size;col++){
    const u=(col+.5)/size, v=Math.abs((row+.5)/size*2-1);
    const edge=(1-v)**1.65;
    const distance=Math.max(0,1-u)**1.3;
    const i=(row*size+col)*4;
    rgba[i]=rgba[i+1]=rgba[i+2]=255;
    rgba[i+3]=Math.round(255*edge*distance);
  }
  const texture=new DataTexture(rgba,size,size,RGBAFormat);
  texture.minFilter=texture.magFilter=LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

/** One shadowless F078 effect, with tapered soft edges and no real lights. */
export function createLighthouseBeam(parent: Object3D) {
  const pivot=new Group();
  pivot.position.set(LIGHTHOUSE.center.x,LIGHTHOUSE.focalHeight,LIGHTHOUSE.center.z);
  pivot.visible=false;
  parent.add(pivot);
  const map=beamMask();
  const material=new MeshBasicMaterial({ color:'#ffe0a6',map,opacity:0,transparent:true,
    depthWrite:false,blending:AdditiveBlending,side:DoubleSide,forceSinglePass:true,toneMapped:false });
  const geometry=new BufferGeometry();
  // Two crossed, open fans suggest volume without a volumetric shader.
  const positions=[
    1.48,0,-.37, 1.48,0,.37, range,-1.6,4.1, range,-1.6,-4.1,
    1.48,-.29,0, 1.48,.29,0, range,.62,0, range,-3.82,0,
  ];
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(positions),3));
  geometry.setAttribute('uv',new BufferAttribute(new Float32Array([0,0,0,1,1,1,1,0,0,0,0,1,1,1,1,0]),2));
  geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const beam=new Mesh(geometry,material);
  beam.renderOrder=3;
  const glowGeometry=new SphereGeometry(.46,12,8);
  const glowMaterial=new MeshBasicMaterial({color:'#fff3bb',transparent:true,opacity:0,
    depthWrite:false,blending:AdditiveBlending,toneMapped:false});
  const glow=new Mesh(glowGeometry,glowMaterial);
  glow.position.x=1.79;
  glow.renderOrder=3;
  pivot.add(beam,glow);
  let state=lighthouseBeamState(0,0,'high',LIGHTHOUSE.center);
  return {
    update(seconds:number,night:number,tier:QualityTier,focus:Point) {
      state=lighthouseBeamState(seconds,night,tier,focus);
      pivot.visible=state.visible;
      if (!state.visible) return;
      pivot.rotation.y=state.yaw;
      beam.scale.x=state.length/range;
      material.opacity=.62*state.opacity;
      glowMaterial.opacity=.92*state.opacity;
    },
    snapshot:()=>state,
    dispose(){
      pivot.removeFromParent();
      geometry.dispose();glowGeometry.dispose();
      material.dispose();glowMaterial.dispose();
      map.dispose();
    },
  };
}
