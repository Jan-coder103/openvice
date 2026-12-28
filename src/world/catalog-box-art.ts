import type { FixtureBox } from './interiors.ts';
import metadata from '../assets/catalog-prefab-bounds.json' with { type: 'json' };
import { loadCatalogMesh, type CatalogMeshPart } from './catalog-tile-art.ts';
export type CatalogBoxPlacement = Readonly<{ id: string; boxes: readonly FixtureBox[] }>;
export type CatalogBoxArt = { id:string; position: [number,number,number]; parts: readonly CatalogMeshPart[]; boxes: readonly FixtureBox[] };
/** The authored box records still own solid volumes. Only their visual
 * representation is exchanged for the approved GLB, with exactly the original
 * export pivot (min Y, centred X/Z). */
export function catalogBoxOrigin(placement: CatalogBoxPlacement): [number,number,number] {
  const spec = (metadata as Record<string,{min:number[];max:number[]}>)[placement.id];
  if(!spec||!placement.boxes.length)throw new Error(`Invalid catalog box group: ${placement.id}`);
  const axis=['x','y','z'] as const;
  const min=axis.map(key=>Math.min(...placement.boxes.map(b=>b.position[key]-b.halfExtents[key])));
  const max=axis.map(key=>Math.max(...placement.boxes.map(b=>b.position[key]+b.halfExtents[key])));
  const position:[number,number,number]=[(min[0]!+max[0]!)/2,min[1]!, (min[2]!+max[2]!)/2];
  for(let i=0;i<3;i++)if(Math.abs(min[i]!-position[i]!-spec.min[i]!)>1e-5||Math.abs(max[i]!-position[i]!-spec.max[i]!)>1e-5)throw new Error(`Catalog box footprint differs: ${placement.id}`);
  return position;
}
export async function prepareCatalogBoxArt(placements: readonly CatalogBoxPlacement[]): Promise<readonly CatalogBoxArt[]> {
  return Promise.all(placements.map(async p=>({id:p.id,position:catalogBoxOrigin(p),parts:await loadCatalogMesh(p.id),boxes:p.boxes})));
}
export function remainingFixtureBoxes<T extends FixtureBox>(boxes: readonly T[], art: readonly CatalogBoxArt[]): readonly T[] {
  if(!art.length)return boxes;
  const replaced=new Set(art.flatMap(p=>p.boxes));
  return boxes.filter(b=>!replaced.has(b));
}
