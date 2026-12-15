import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { BeachUmbrella } from '../world/beach-life.ts';
import type { RoomBox } from '../world/interiors.ts';

type Vertex = readonly [number, number, number];

/** One static, colored batch for a beach pocket; no texture fetch or prop entities. */
export function addBeachFixtures(parent: Object3D, boxes: readonly RoomBox[], umbrellas: readonly BeachUmbrella[]) {
  const positions: number[] = [], colors: number[] = [];
  const color = new Color();
  function point([x,y,z]: Vertex) {
    positions.push(x,y,z);
    colors.push(color.r,color.g,color.b);
  }
  function triangle(a: Vertex,b: Vertex,c: Vertex) {
    point(a); point(b); point(c);
  }

  const unitBox = new BoxGeometry(1,1,1);
  const template = unitBox.getAttribute('position'), order = unitBox.getIndex()!;
  function appendBox(x: number,y: number,z: number, w: number,h: number,d: number, paint: string) {
    color.set(paint);
    for(let i=0;i<order.count;i++) {
      const j=order.getX(i);
      point([x+template.getX(j)*w,y+template.getY(j)*h,z+template.getZ(j)*d]);
    }
  }
  for(const {position:p,halfExtents:h,color:paint} of boxes) appendBox(p.x,p.y,p.z,h.x*2,h.y*2,h.z*2,paint);
  for(const umbrella of umbrellas) {
    const {x,z,radius} = umbrella;
    appendBox(x,.12,z,.31,.21,.31,'#827767');
    appendBox(x,1.13,z,.074,2.18,.074,'#a7835d');
    const sectors=12;
    const ring=(i:number, r:number, y:number):Vertex =>
      [x+Math.cos(i*Math.PI*2/sectors)*r,y,z+Math.sin(i*Math.PI*2/sectors)*r];
    for(let i=0;i<sectors;i++) {
      color.set(i%2 ? '#f5ead0' : umbrella.color);
      const a=ring(i,radius,1.85),b=ring(i+1,radius,1.85);
      const a1=ring(i,radius,.16+1.85),b1=ring(i+1,radius,.16+1.85);
      const c=ring(i,radius*.55,2.22),d=ring(i+1,radius*.55,2.22);
      triangle([x,2.35,z],d,c);
      triangle(c,d,b1); triangle(c,b1,a1);
      triangle(a1,b1,b); triangle(a1,b,a);
    }
    appendBox(x,2.365,z,.081,.065,.081,'#a7835d');
  }
  unitBox.dispose();
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(positions),3));
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(colors),3));
  geometry.computeVertexNormals();
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.91});
  const fixture=new Mesh(geometry,material);
  fixture.castShadow=fixture.receiveShadow=true;
  fixture.userData.traceSubjectId='beach-life-fixtures';
  parent.add(fixture);
  return {dispose(){fixture.removeFromParent();geometry.dispose();material.dispose();}};
}
