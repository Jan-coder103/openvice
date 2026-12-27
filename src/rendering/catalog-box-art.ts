import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import type { CatalogBoxArt } from '../world/catalog-box-art.ts';
/** Use the same materials, shadow policy and cutaway ownership as the original
 * box batches. GLB source attributes are borrowed, not changed or regenerated. */
export function mountCatalogBoxArt(parent:Object3D, art:readonly CatalogBoxArt[], shadow:boolean) {
  const root=new Group(),roof=new Group();roof.name='catalog-cutaway';root.add(roof);
  const resources:{dispose():void}[]=[];
  for(const placement of art)for(const part of placement.parts){
    const geometry=new BufferGeometry();geometry.setAttribute('position',new BufferAttribute(part.positions,3));
    geometry.setAttribute('color',new BufferAttribute(part.colors,3));geometry.setAttribute('normal',new BufferAttribute(part.normals,3));
    const transparent=part.name.startsWith('opacity-');
    const material=transparent?new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:Number(part.name.slice(8))/100,depthWrite:false}):new MeshStandardMaterial({vertexColors:true,roughness:.88});
    const mesh=new Mesh(geometry,material);mesh.position.set(...placement.position);mesh.castShadow=mesh.receiveShadow=shadow&&!transparent;
    mesh.userData.traceAssetId=placement.id;mesh.userData.traceSubjectId=`catalog-fixture:${placement.id}:${part.name}`;
    (part.name==='roof'?roof:root).add(mesh);resources.push(geometry,material);
  }
  parent.add(root);let disposed=false;
  return {roof:roof.children.length?roof:undefined,dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const r of resources)r.dispose();}};
}
