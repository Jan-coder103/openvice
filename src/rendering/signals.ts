import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import type { SignalVisual, SignalColor } from '../traffic/signals';
import { createSceneryLayer } from './scenery.ts';

/** One bounded model cache, shared lamp resources, and disposable nearby heads. */
export function createSignalArt(parent: Object3D, registry: AssetRegistry) {
  const root = new Group(); parent.add(root);
  const scenery = createSceneryLayer(root,registry);
  const pole = new BoxGeometry(.22,3.2,.22); pole.translate(0,1.6,0);
  const bulb = new SphereGeometry(.13,10,6);
  const stripe = new PlaneGeometry(1,.24); stripe.rotateX(-Math.PI/2);
  const dark = new MeshBasicMaterial({color:'#152426'}), white = new MeshBasicMaterial({color:'#f4f0cf'});
  const materials: Record<SignalColor, MeshBasicMaterial> = {
    red:new MeshBasicMaterial({color:'#ff3326'}),amber:new MeshBasicMaterial({color:'#ffbc22'}),
    green:new MeshBasicMaterial({color:'#34fa93'}),
  };
  type Entry = { group: Group; lamps: Mesh[]; cap: Mesh; lines: Mesh[]; art: {dispose():void}; color:SignalColor };
  const entries = new Map<string,Entry>();
  function release(id:string,entry:Entry) {
    entry.art.dispose(); entry.group.removeFromParent();
    for (const line of entry.lines) line.removeFromParent();
    entries.delete(id);
  }
  return {
    update(heads:readonly SignalVisual[]) {
      const wanted=new Set(heads.map(h=>h.id));
      for(const [id,entry]of entries)if(!wanted.has(id))release(id,entry);
      for(const head of heads){
        let entry=entries.get(head.id);
        if(!entry){
          const group=new Group(), fallback=new Mesh(pole,dark);
          group.position.set(head.x,head.y??.027,head.z);group.rotation.y=head.yaw;root.add(group);
          if(head.pole!==false)group.add(fallback);
          const colors:SignalColor[]=['red','amber','green'];
          const lamps=colors.map((_,i)=>{const mesh=new Mesh(bulb,dark);mesh.position.set(0,2.92-i*.31,.165);group.add(mesh);return mesh;});
          // A small cap makes the active phase legible from the elevated island camera.
          const cap=new Mesh(bulb,dark);cap.position.y=3.23;group.add(cap);
          // Fallback is local to the same group; the GLB has its own world placement.
          const art=head.pole===false ? {dispose(){}} : scenery.addTile([{id:head.id,model:'traffic-light-5e5ae6',position:[head.x,head.y??.027,head.z],
            yaw:head.yaw,scale:[1,1,1],bounds:{min:{x:head.x-.4,z:head.z-.4},max:{x:head.x+.4,z:head.z+.4}}}],new Map([[head.id,fallback]]));
          const lines=head.stops.map(stop=>{const mesh=new Mesh(stripe,white);mesh.scale.x=stop.width;
            mesh.position.set(stop.x,(stop.y??.027)+.028,stop.z);mesh.rotation.y=stop.yaw;root.add(mesh);return mesh;});
          entry={group,lamps,cap,lines,art,color:head.color};entries.set(head.id,entry);
        }
        entry.color=head.color;
        entry.lamps.forEach((lamp,i)=>{lamp.material=['red','amber','green'][i]===head.color?materials[head.color]:dark;});
        entry.cap.material=materials[head.color];
      }
    },
    snapshot:()=>({heads:[...entries].map(([id,e])=>({id,color:e.color})),art:scenery.snapshot()}),
    dispose(){for(const[id,entry]of entries)release(id,entry);scenery.dispose();root.removeFromParent();
      pole.dispose();bulb.dispose();stripe.dispose();dark.dispose();white.dispose();
      for(const material of Object.values(materials))material.dispose();},
  };
}
