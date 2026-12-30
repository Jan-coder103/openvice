import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { FishingState } from '../gameplay/fishing.ts';

export function createLineFishing(parent:Object3D) {
  const group=new Group(), rodGeometry=new CylinderGeometry(.024,.043,1,6), lineGeometry=new CylinderGeometry(.013,.013,1,5);
  const ball=new SphereGeometry(.115,8,6), fishBody=new SphereGeometry(.23,8,6), tail=new ConeGeometry(.125,.22,5);
  const rodColor=new MeshBasicMaterial({color:'#bd8550'}), lineColor=new MeshBasicMaterial({color:'#fcf6d5'});
  const red=new MeshBasicMaterial({color:'#fb673a'}), scales=new MeshBasicMaterial({color:'#7ad7c4'});
  const rod=new Mesh(rodGeometry,rodColor), line=new Mesh(lineGeometry,lineColor), bobber=new Mesh(ball,red);
  const fish=new Group(), body=new Mesh(fishBody,scales), fin=new Mesh(tail,scales);
  body.scale.set(1.05,.48,.59);fin.position.x=-.26;fin.rotation.z=-Math.PI/2;fish.add(body,fin);
  group.add(rod,line,bobber,fish); parent.add(group);
  const hand=new Vector3(),tip=new Vector3(),end=new Vector3(),axis=new Vector3(),up=new Vector3(0,1,0);
  function segment(mesh:Mesh,a:Vector3,b:Vector3) {
    axis.subVectors(b,a);mesh.scale.y=axis.length();mesh.position.copy(a).lerp(b,.5);
    mesh.quaternion.setFromUnitVectors(up,axis.normalize());
  }
  return {
    update({spot,origin,y,stage,age}:FishingState) {
      const dx=spot.water.x-origin.x,dz=spot.water.z-origin.z,n=Math.hypot(dx,dz)||1;
      const fx=dx/n,fz=dz/n, lift=stage==='caught'?Math.min(1,age*2.7):0;
      hand.set(origin.x+fz*.24,y+.19,origin.z-fx*.24);
      tip.set(hand.x+fx*(1.4-lift*.53),hand.y+.28+lift*.95,hand.z+fz*(1.4-lift*.53));
      const cast=stage==='cast'?Math.min(1,age/.55):1, reel=stage==='caught'?Math.min(1,age*1.35):0;
      const flight=Math.sin(cast*Math.PI)*.90;
      end.set(origin.x+dx*cast*(1-.82*reel), (spot.waterY ?? .085)+flight+lift*.98+
        (stage==='bite' ? Math.sin(age*20)*.155 : Math.sin(age*6)*.025),origin.z+dz*cast*(1-.82*reel));
      segment(rod,hand,tip);segment(line,tip,end);
      line.visible=stage!=='missed';bobber.visible=stage!=='caught'&&stage!=='missed';bobber.position.copy(end);
      fish.visible=stage==='caught';fish.position.copy(end);fish.rotation.set(0,0,.4+Math.sin(age*21)*.3);
    },
    dispose(){
      group.removeFromParent();
      for(const resource of [rodGeometry,lineGeometry,ball,fishBody,tail,rodColor,lineColor,red,scales]) resource.dispose();
    },
  };
}
