import { loadCatalogMesh, type CatalogMeshPart } from '../world/catalog-tile-art.ts';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { BeachUmbrella } from '../world/beach-life.ts';
import type { RoomBox } from '../world/interiors.ts';

type Vertex = readonly [number, number, number];
const umbrellaIds: Record<string,string> = {'#277f86':'procedural-beach-umbrella-teal','#cb654d':'procedural-beach-umbrella-coral','#5d79a5':'procedural-beach-umbrella-blue'};
export async function prepareBeachUmbrellas(umbrellas:readonly BeachUmbrella[]) {
  const ids=[...new Set(umbrellas.map(u=>umbrellaIds[u.color]??''))];
  if(ids.includes(''))throw new Error('Unknown beach umbrella catalog variant');
  return new Map(await Promise.all(ids.map(async id=>[id,await loadCatalogMesh(id)] as const)));
}

/** One static, colored batch for a beach pocket; no texture fetch or prop entities. */
export function addBeachFixtures(parent: Object3D, boxes: readonly RoomBox[], umbrellas: readonly BeachUmbrella[], sources: ReadonlyMap<string,readonly CatalogMeshPart[]>) {
  const positions: number[] = [], colors: number[] = [];
  const color = new Color();
  function point([x,y,z]: Vertex) {
    positions.push(x,y,z);
    colors.push(color.r,color.g,color.b);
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
    const parts=sources.get(umbrellaIds[umbrella.color]!);
    if(!parts)throw new Error('Beach umbrella catalog source not prepared');
    const ratio=umbrella.radius/1.27;
    for(const part of parts)for(let i=0;i<part.positions.length;i+=3){
      // Only the canopy radius varies; pole, base and cap remain the same size.
      const canopy=i>=72*3&&i<(72+180)*3;
      positions.push(umbrella.x+part.positions[i]!*(canopy?ratio:1),.015+part.positions[i+1]!,umbrella.z+part.positions[i+2]!*(canopy?ratio:1));
      colors.push(part.colors[i]!,part.colors[i+1]!,part.colors[i+2]!);
    }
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
