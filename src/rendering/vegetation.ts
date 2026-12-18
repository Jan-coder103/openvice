import type { PrepareMaterial } from './material-warmup.ts';
import type { ModelTracer } from '../profiling/trace.ts';
import { CylinderGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BufferGeometry, Material, Mesh } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import { getPlantTrunks, PLANT_BASE_Y } from '../world/vegetation.ts';
import type { Planting, VegetationModelId } from '../world/vegetation';

type Part = { readonly geometry: BufferGeometry; readonly material: Material | Material[]; readonly matrix: Matrix4 };

function staticParts(template: Object3D): Part[] {
  template.updateMatrixWorld(true);
  const parts: Part[] = [];
  template.traverse(object => {
    const mesh = object as Mesh;
    if (mesh.isMesh) parts.push({
      geometry: mesh.geometry, material: mesh.material, matrix: mesh.matrixWorld.clone(),
    });
  });
  return parts;
}

// The supplied palm's trunk/leaves and coconuts use the same material and
// vertex layout. Bake their immutable local transforms once, not per tile.
function combineParts(parts: Part[]): Part[] {
  const first = parts[0];
  if (!first || parts.length < 2 || Array.isArray(first.material)
    || parts.some(part => part.material !== first.material)) return parts;
  const copies = parts.map(part => part.geometry.clone().applyMatrix4(part.matrix));
  const merged = mergeGeometries(copies);
  copies.forEach(geometry => geometry.dispose());
  if (!merged) return parts;
  new Set(parts.map(part => part.geometry)).forEach(geometry => geometry.dispose());
  return [{ geometry: merged, material: first.material, matrix: new Matrix4() }];
}

function disposeParts(parts: readonly Part[]): void {
  new Set(parts.map(part => part.geometry)).forEach(geometry => geometry.dispose());
  new Set(parts.flatMap(part => part.material)).forEach(material => material.dispose());
}

export interface VegetationSnapshot {
  readonly models: Readonly<Partial<Record<VegetationModelId, 'loading' | 'ready' | 'unavailable'>>>;
  readonly instances: Readonly<Partial<Record<VegetationModelId, number>>>;
  readonly batches: number;
  readonly cachedPrimitives: number;
  readonly instanceBufferBytes: number;
}

export const emptyVegetationSnapshot: VegetationSnapshot = {
  models: {}, instances: {}, batches: 0, cachedPrimitives: 0, instanceBufferBytes: 0,
};

/** The three registered static variants own shared primitives; each tile owns only batches. */
export function createVegetationLayer(parent: Object3D, registry: AssetRegistry, trace?: () => ModelTracer | undefined, prepare?: PrepareMaterial) {
  type Model = { state: 'loading' | 'ready' | 'unavailable'; parts?: readonly Part[] };
  type Tile = { id: string;
    group: Group;
    sites: Map<VegetationModelId, Planting[]>;
    batches: Map<VegetationModelId, InstancedMesh[]>;
    fallback: Map<VegetationModelId, InstancedMesh>;
  };
  const models = new Map<VegetationModelId, Model>();
  const tiles = new Set<Tile>();
  const requests = new AbortController();
  const placement = new Object3D(), matrix = new Matrix4();
  let palmTemplate: Group | undefined;
  let fallbackArt: { geometry: CylinderGeometry; material: MeshBasicMaterial } | undefined;

  function removeFallback(tile: Tile, id: VegetationModelId): void {
    const mesh = tile.fallback.get(id);
    if (!mesh) return;
    mesh.removeFromParent();
    mesh.dispose();
    tile.fallback.delete(id);
  }

  function showFallback(tile: Tile, id: VegetationModelId): void {
    const trunks = tile.sites.get(id)?.flatMap(getPlantTrunks);
    if (!trunks?.length) return;
    // Keep an obstacle visible even before its asset arrives, or if it fails.
    fallbackArt ??= { geometry: new CylinderGeometry(1, 1, 2, 8), material: new MeshBasicMaterial({ color: 0x7f6a4e }) };
    const mesh = new InstancedMesh(fallbackArt.geometry, fallbackArt.material, trunks.length);
    trunks.forEach(({ position, radius, halfHeight }, i) => {
      placement.position.set(position.x, position.y, position.z);
      placement.rotation.set(0, 0, 0);
      placement.scale.set(radius, halfHeight, radius);
      placement.updateMatrix();
      mesh.setMatrixAt(i, placement.matrix);
    });
    mesh.userData.traceSubjectId = `vegetation-fallback:${tile.id}:${id}`;
    mesh.computeBoundingSphere();
    tile.group.add(mesh);
    tile.fallback.set(id, mesh);
  }

  function attach(tile: Tile, id: VegetationModelId, parts: readonly Part[]): void {
    const sites = tile.sites.get(id);
    if (!sites?.length) return;
    const batches = parts.map(part => {
      const mesh = new InstancedMesh(part.geometry, part.material, sites.length);
      sites.forEach((site, i) => {
        placement.position.set(site.origin.x, (site.height ?? 0) + PLANT_BASE_Y, site.origin.z);
        placement.rotation.y = site.yaw;
        placement.scale.setScalar(site.scale);
        placement.updateMatrix();
        mesh.setMatrixAt(i, matrix.multiplyMatrices(placement.matrix, part.matrix));
      });
      mesh.userData.traceAssetId = id;
      mesh.userData.traceSubjectId = `vegetation:${tile.id}`;
      // Cull per tile and primitive, using the full transformed canopies.
      // Instance transforms are immutable for this tile after upload.
      mesh.computeBoundingSphere();
      // Foliage shades the ground; thin leaves are not worth sampling shadows.
      mesh.castShadow = true;
      tile.group.add(mesh);
      return mesh;
    });
    tile.batches.set(id, batches);
    removeFallback(tile, id);
  }

  function remove(tile: Tile): void {
    tile.group.removeFromParent();
    for (const batches of tile.batches.values()) {
      for (const mesh of batches) mesh.dispose();
    }
    for (const id of tile.fallback.keys()) removeFallback(tile, id);
    tile.group.clear();
    tile.batches.clear();
    tile.sites.clear();
  }

  function load(id: VegetationModelId): Model {
    const existing = models.get(id);
    if (existing) return existing;
    const model: Model = { state: 'loading' };
    models.set(id, model);
    // F020's closed set of three static, untextured models bounds this
    // scene-local cache even when walking far away and back.
    void (async () => {
      try {
        if (registry.getModel(id).category !== 'vegetation') throw new Error('Invalid vegetation category.');
        const url = registry.getModelUrl(id);
        const report = trace?.();
        const download = report?.span();
        const [{ GLTFLoader }, bytes] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          fetch(url, { signal: requests.signal }).then(async response => {
            if (!response.ok) throw new Error(`Vegetation request failed: HTTP ${response.status}.`);
            const bytes = await response.arrayBuffer();
            if (download) report?.event('vegetation-download', id, download);
            return bytes;
          }),
        ]);
        if (requests.signal.aborted) return;
        const decode = report?.span();
        const { scene } = await new GLTFLoader().parseAsync(bytes, '');
        if (decode) report?.event('vegetation-decode', id, decode);
        const source = staticParts(scene);
        if (requests.signal.aborted) { disposeParts(source); return; }
        const parts = combineParts(source);
        if (!parts.length) throw new Error('Empty vegetation model.');
        // Warm the actual instanced vertex layout. Keep this one-instance,
        // detached template so its shared cache state survives the last tile.
        if (prepare && id === 'palm-tree-a307da') {
          const template = palmTemplate = new Group();
          for (const part of parts) {
            const mesh = new InstancedMesh(part.geometry, part.material, 1);
            mesh.setMatrixAt(0, part.matrix);
            mesh.frustumCulled = false;
            mesh.castShadow = true;
            mesh.userData.traceAssetId = id;
            template.add(mesh);
          }
          await prepare(id, template);
          if (requests.signal.aborted) { disposeParts(parts); return; }
        }
        const install = report?.span();
        model.parts = parts;
        for (const tile of tiles) attach(tile, id, parts);
        model.state = 'ready';
        if (install) report?.event('vegetation-install', id, install);
      } catch {
        // Missing or malformed art leaves the solid-trunk visual in place.
        // Do not retry on every streamed tile or stop the scene.
        model.state = 'unavailable';
      }
    })();
    return model;
  }

  return {
    addTile(id: string, plantings: readonly Planting[]) {
      if (!plantings.length || requests.signal.aborted) return { dispose() {} };
      const tile: Tile = { id, group: new Group(), sites: new Map(), batches: new Map(), fallback: new Map() };
      for (const site of plantings) {
        const list = tile.sites.get(site.model);
        if (list) list.push(site);
        else tile.sites.set(site.model, [site]);
      }
      parent.add(tile.group);
      tiles.add(tile);
      for (const id of tile.sites.keys()) {
        const { parts } = load(id);
        if (parts) {
          const report = trace?.();
          const install = report?.span();
          attach(tile, id, parts);
          if (install) report?.event('vegetation-install', id, install);
        }
        else showFallback(tile, id);
      }
      return { dispose() { if (tiles.delete(tile)) remove(tile); } };
    },
    snapshot(): VegetationSnapshot {
      const instances: Partial<Record<VegetationModelId, number>> = {};
      let batches = 0, instanceBufferBytes = 0, cachedPrimitives = 0;
      for (const tile of tiles) {
        for (const [id, meshes] of tile.batches) {
          instances[id] = (instances[id] ?? 0) + meshes[0]!.count;
          batches += meshes.length;
          for (const mesh of meshes) instanceBufferBytes += mesh.instanceMatrix.array.byteLength;
        }
      }
      for (const model of models.values()) cachedPrimitives += model.parts?.length ?? 0;
      return { models: Object.fromEntries([...models].map(([id, model]) => [id, model.state])),
        instances, batches, cachedPrimitives, instanceBufferBytes };
    },
    dispose(): void {
      if (requests.signal.aborted) return;
      requests.abort();
      for (const tile of tiles) remove(tile);
      tiles.clear();
      palmTemplate?.traverse(object => { if ((object as InstancedMesh).isInstancedMesh) (object as InstancedMesh).dispose(); });
      palmTemplate = undefined;
      for (const { parts } of models.values()) if (parts) disposeParts(parts);
      models.clear();
      fallbackArt?.geometry.dispose();
      fallbackArt?.material.dispose();
      fallbackArt = undefined;
    },
  };
}
