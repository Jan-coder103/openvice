import { BoxGeometry, BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, SphereGeometry } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { CombatPoint, CombatSlot, CombatVisuals } from '../combat/index.ts';

export function createCombatArt(parent:Object3D){
  const root=new Group(); parent.add(root);
  const ball=new SphereGeometry(.12,8,6), box=new BoxGeometry(1,1,1);
  const white=new MeshStandardMaterial({color:'#e4f8ff',roughness:.79});
  const dark=new MeshStandardMaterial({color:'#333f54',roughness:.64});
  const accent=new MeshStandardMaterial({color:'#82bcc5',roughness:.52});
  const effect=new MeshBasicMaterial({color:'#ffdf9a'});
  const ice=new MeshBasicMaterial({color:'#e0f6ff'});
  const lineMaterial=new LineBasicMaterial({color:'#ffe5a7',transparent:true,opacity:.65});
  const pistol=new Group(), readyBall=new Mesh(ball,white);
  root.add(pistol,readyBall);
  function piece(x:number,y:number,z:number,w:number,h:number,l:number,material = dark){
    const mesh=new Mesh(box,material);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,l);
    pistol.add(mesh);
  }
  piece(0,0,.07,.092,.105,.32);
  piece(0,-.075,-.04,.10,.135,.095);
  piece(0,.028,.075,.096,.037,.24,accent);
  pistol.visible=readyBall.visible=false;
  const traces=Array.from({length:8},()=>{
    const points=new Float32Array(6), mesh=new BufferGeometry();
    mesh.setAttribute('position',new BufferAttribute(points,3));
    const line=new Line(mesh,lineMaterial);line.frustumCulled=false;line.visible=false;root.add(line);
    return {points,line,mesh};
  });
  const snow=Array.from({length:8},()=>{
    const mesh=new Mesh(ball,white);mesh.visible=false;root.add(mesh);return mesh;
  });
  const splats=Array.from({length:8},()=>{
    const mesh=new Mesh(ball,ice);mesh.visible=false;root.add(mesh);return mesh;
  });
  return {
    update(visuals?:CombatVisuals,held?:{position:CombatPoint;yaw:number;slot:CombatSlot}){
      pistol.visible=held?.slot==='pistol';
      readyBall.visible=held?.slot==='snowball';
      if(held&&(pistol.visible||readyBall.visible)){
        const asset=pistol.visible?pistol:readyBall;
        // A small right-side silhouette moves with the player's aimed heading.
        const {x,y,z}=held.position, s=Math.sin(held.yaw),c=Math.cos(held.yaw);
        asset.position.set(x+s*.36-c*.20,y+.21,z+c*.36+s*.20);
        asset.rotation.y=held.yaw;
      }
      for(const [i,t] of traces.entries()){
        const trace=visuals?.traces[i];
        t.line.visible=!!trace;if(!trace)continue;
        t.points.set([trace.from.x,trace.from.y,trace.from.z,trace.to.x,trace.to.y,trace.to.z]);
        t.mesh.getAttribute('position').needsUpdate=true;
      }
      for(const [i,mesh] of snow.entries()){
        const p=visuals?.balls[i];mesh.visible=!!p;if(p)mesh.position.set(p.x,p.y,p.z);
      }
      for(const [i,mesh] of splats.entries()){
        const p=visuals?.puffs[i];mesh.visible=!!p;if(!p||!visuals)continue;
        mesh.material=p.snow?ice:effect;
        mesh.position.set(p.point.x,p.point.y,p.point.z);
        const life=Math.max(0,Math.min(1,(p.expires-visuals.time)/(p.snow?.25:.18)));
        mesh.scale.setScalar(p.snow?1.5+(1-life)*1.6:.8*life);
      }
    },
    dispose(){
      root.removeFromParent();
      for(const t of traces)t.mesh.dispose();
      ball.dispose();box.dispose();white.dispose();dark.dispose();accent.dispose();effect.dispose();ice.dispose();lineMaterial.dispose();
    },
  };
}
