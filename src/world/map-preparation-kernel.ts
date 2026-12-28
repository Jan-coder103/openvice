import { prepareCatalogTileArt, type CatalogTileArt } from './catalog-tile-art.ts';
import { buildIslandMesh } from './island.ts';
import type { IslandMesh } from './island.ts';
import type { IslandDraft } from '../editor/map.ts';
import { buildRoadNetwork } from '../editor/roads.ts';
import { buildCustomTerrain, customPlants } from '../editor/terrain.ts';

export type TileRequest = {
  kind: 'tile';
  bounds: Parameters<typeof buildIslandMesh>[0];
  replace: Parameters<typeof buildIslandMesh>[2];
  parking: Parameters<typeof buildIslandMesh>[3];
  parkingPads: Parameters<typeof buildIslandMesh>[5];
  foundations: boolean;
};
export type MapRequest = { kind: 'custom'; map: IslandDraft };
export type PreparationRequest = TileRequest | MapRequest;
export type CustomPreparation = {
  roads: ReturnType<typeof buildRoadNetwork>;
  mesh: IslandMesh;
  plants: ReturnType<typeof customPlants>;
};
export type PreparationPayload = IslandMesh | CustomPreparation;
export type PreparationReply = { ok: true; data: PreparationPayload } | { ok: false; message: string };

export function prepareMapData(request: PreparationRequest, catalogArt?: CatalogTileArt): PreparationPayload {
  if (request.kind === 'tile') {
    return buildIslandMesh(request.bounds, 'tile', request.replace, request.parking, true,
      request.parkingPads, request.foundations, undefined, catalogArt);
  }
  const roads = buildRoadNetwork(request.map);
  return { roads, mesh: buildCustomTerrain(request.map, roads), plants: customPlants(request.map, roads) };
}

/** Fetch only the catalog GLBs touching this tile, before synchronous clipping. */
export async function prepareMapDataAsync(request: PreparationRequest): Promise<PreparationPayload> {
  const art=request.kind==='tile'?await prepareCatalogTileArt(request.bounds):undefined;
  return prepareMapData(request,art);
}
