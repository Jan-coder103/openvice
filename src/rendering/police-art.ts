import { BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { PoliceVisuals } from '../police/index.ts';

export function createPoliceArt(scene:Object3D) {
  const root=new Group();scene.add(root);
  const lampBase=new BoxGeometry(.9,.09,.22), bulb=new BoxGeometry(.4,.13,.20);
  const base=new MeshBasicMaterial({ color:'#171e2b' });
  const lampColors=['#fc5863','#61baff'].map(color=>new MeshBasicMaterial({color}));
  const roof=new Group(), bar=new Mesh(lampBase,base);
  const bulbs=lampColors.map((m,i)=>{
    const l=new Mesh(bulb,m);l.position.set((i?1:-1)*.225,.07,0);roof.add(l);return l;
  });
  const dim=new MeshBasicMaterial({color:'#394962'});
  roof.add(bar);root.add(roof);roof.visible=false;
  const search=new MeshBasicMaterial({color:'#7ad2ff',side:DoubleSide,transparent:true,opacity:.17,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const alert=new MeshBasicMaterial({color:'#ffbd7d',side:DoubleSide,transparent:true,opacity:.23,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const zones=Array.from({length:2},()=>{
    const geometry=new BufferGeometry(), points=new Float32Array(17*9);
    geometry.setAttribute('position',new BufferAttribute(points,3));
    const mesh=new Mesh(geometry,search);
    mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=2;
    root.add(mesh);return {mesh,points,geometry};
  });
  let pulseMesh:Mesh<BoxGeometry,MeshBasicMaterial>|null=null;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let last:PoliceVisuals['cones']|undefined;
  return {
    update(art:PoliceVisuals){
      const car=art.cruiser;
      roof.visible=Boolean(car);
      if(car){
        roof.position.set(car.position.x,car.position.y,car.position.z);roof.rotation.y=car.yaw;
        const lit=Math.floor(art.seconds*2)%2;
        for(const [i,l] of bulbs.entries())l.material=car.lights&&(reduced.matches||i===lit)?lampColors[i]!:dim;
      }
      const pulse=reduced.matches?null:art.pulse;
      if(pulse){
        if(!pulseMesh){
          pulseMesh=new Mesh(new BoxGeometry(.035,.035,1),new MeshBasicMaterial({color:'#ffd78e'}));
          root.add(pulseMesh);
        }
        pulseMesh.visible=true;
        const {from,to}=pulse;
        pulseMesh.position.set((from.x+to.x)*.5,(from.y+to.y)*.5,(from.z+to.z)*.5);
        pulseMesh.scale.z=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
        pulseMesh.lookAt(to.x,to.y,to.z);
      }else if(pulseMesh)pulseMesh.visible=false;
      if(last===art.cones)return;
      last=art.cones;
      for(const [i,zone] of zones.entries()){
        const cone=art.cones[i];zone.mesh.visible=Boolean(cone);
        if(!cone)continue;
        let offset=0;
        for(let j=1;j<cone.points.length;j++){
          const a=cone.points[j-1]!,b=cone.points[j]!;
          zone.points.set([cone.origin.x,.09,cone.origin.z,a.x,.09,a.z,b.x,.09,b.z],offset);
          offset+=9;
        }
        zone.geometry.setDrawRange(0,offset/3);
        zone.mesh.material=cone.alert?alert:search;
        zone.geometry.getAttribute('position').needsUpdate=true;
      }
    },
    dispose(){
      root.removeFromParent();
      for(const zone of zones)zone.geometry.dispose();
      pulseMesh?.geometry.dispose();pulseMesh?.material.dispose();
      lampBase.dispose();bulb.dispose();base.dispose();dim.dispose();search.dispose();alert.dispose();
      for(const material of lampColors)material.dispose();
    },
  };
}
