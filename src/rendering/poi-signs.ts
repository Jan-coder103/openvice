import { CanvasTexture, DoubleSide, Group, InstancedMesh, MeshBasicMaterial, PlaneGeometry, Object3D, SRGBColorSpace } from 'three/webgpu';
import type { PoiRole } from '../gameplay/poi-roles.ts';
import { POI_NAMES } from '../gameplay/poi-roles.ts';
export type PoiSign={id:string;role:PoiRole;x:number;y:number;z:number;yaw:number};
/** A small reusable sign per role, instanced and scoped to the nearby world.
 * Signs are presentation only: functional collision/entrance gates are independent. */
export function createPoiSigns(parent:Object3D){
  const group=new Group(),geometry=new PlaneGeometry(2.5,.65),transform=new Object3D();parent.add(group);
  const batches=new Map<PoiRole,{mesh:InstancedMesh;texture:CanvasTexture;material:MeshBasicMaterial}>();let signature='';
  function batch(role:PoiRole){
    let b=batches.get(role);if(b)return b;
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=100;const ctx=canvas.getContext('2d')!;
    ctx.fillStyle=role==='hospital'?'#9b3341':role==='police'?'#214764':'#174e53';ctx.fillRect(0,0,384,100);ctx.strokeStyle='#e2eee3';ctx.lineWidth=7;ctx.strokeRect(5,5,374,90);ctx.fillStyle='#fff3d4';ctx.font='bold 30px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(POI_NAMES[role].toUpperCase(),192,50,352);
    const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace;const material=new MeshBasicMaterial({map:texture,side:DoubleSide});
    const mesh=new InstancedMesh(geometry,material,24);mesh.count=0;mesh.frustumCulled=false;group.add(mesh);b={mesh,texture,material};batches.set(role,b);return b;
  }
  return {update(signs:readonly PoiSign[]){const key=signs.map(s=>s.id+':'+s.x+':'+s.z).join('|');if(key===signature)return;signature=key;for(const b of batches.values())b.mesh.count=0;for(const sign of signs.slice(0,24)){const b=batch(sign.role);transform.position.set(sign.x,sign.y+2.35,sign.z);transform.rotation.set(0,sign.yaw,0);transform.updateMatrix();b.mesh.setMatrixAt(b.mesh.count++,transform.matrix);b.mesh.instanceMatrix.needsUpdate=true;}},dispose(){group.removeFromParent();for(const b of batches.values()){b.mesh.dispose();b.texture.dispose();b.material.dispose();}geometry.dispose();batches.clear();}};
}
