import { Group } from 'three/webgpu';
import type { BufferGeometry, Material, Mesh, Object3D } from 'three/webgpu';
import type { AssetRegistry } from '../assets/index';
import type { Planting, VegetationModelId } from '../world/vegetation';

function disposeTemplate(template: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  template.traverse(object => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export interface VegetationSnapshot {
  readonly models: Readonly<Partial<Record<VegetationModelId, 'loading' | 'ready' | 'unavailable'>>>;
  readonly instances: Readonly<Partial<Record<VegetationModelId, number>>>;
}

/** F020 keeps cosmetic downloads out of the terrain/physics critical path. */
export function createVegetationLayer(parent: Object3D, registry: AssetRegistry) {
  type Model = { state: 'loading' | 'ready' | 'unavailable'; template?: Object3D };
  type Tile = { group: Group; plantings: readonly Planting[]; counts: Partial<Record<VegetationModelId, number>> };
  const models = new Map<VegetationModelId, Model>();
  const tiles = new Set<Tile>();
  const requests = new AbortController();
  const attach = (tile: Tile, plant: Planting, template: Object3D): void => {
    const instance = template.clone(true);
    instance.position.set(plant.origin.x, .012, plant.origin.z);
    instance.rotation.y = plant.yaw;
    instance.scale.setScalar(plant.scale);
    tile.group.add(instance);
    tile.counts[plant.model] = (tile.counts[plant.model] ?? 0) + 1;
  };

  function load(id: VegetationModelId): Model {
    const existing = models.get(id);
    if (existing) return existing;
    const model: Model = { state: 'loading' };
    models.set(id, model);
    // F020 uses just three reviewed static, untextured models. Sharing each
    // decoded source within the session establishes clear disposal ownership.
    void (async () => {
      try {
        if (registry.getModel(id).category !== 'vegetation') throw new Error('Invalid vegetation category.');
        const url = registry.getModelUrl(id);
        const [{ GLTFLoader }, response] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'), fetch(url, { signal: requests.signal }),
        ]);
        if (!response.ok) throw new Error(`Vegetation request failed: HTTP ${response.status}.`);
        const bytes = await response.arrayBuffer();
        if (requests.signal.aborted) return;
        const { scene } = await new GLTFLoader().parseAsync(bytes, '');
        if (requests.signal.aborted) { disposeTemplate(scene); return; }
        model.template = scene;
        model.state = 'ready';
        for (const tile of tiles) {
          for (const plant of tile.plantings) if (plant.model === id) attach(tile, plant, scene);
        }
      } catch {
        // Missing/malformed decoration leaves the native grass and terrain
        // intact. Do not retry on every streamed tile or stop the scene.
        model.state = 'unavailable';
      }
    })();
    return model;
  }

  return {
    addTile(plantings: readonly Planting[]) {
      if (!plantings.length || requests.signal.aborted) return { dispose() {} };
      const tile: Tile = { group: new Group(), plantings, counts: {} };
      parent.add(tile.group);
      tiles.add(tile);
      for (const plant of plantings) {
        const { template } = load(plant.model);
        if (template) attach(tile, plant, template);
      }
      return { dispose() {
        if (tiles.delete(tile)) tile.group.removeFromParent();
      } };
    },
    snapshot(): VegetationSnapshot {
      const instances: Partial<Record<VegetationModelId, number>> = {};
      for (const tile of tiles) {
        for (const [id, count] of Object.entries(tile.counts) as [VegetationModelId, number][]) {
          instances[id] = (instances[id] ?? 0) + count;
        }
      }
      return { models: Object.fromEntries([...models].map(([id, model]) => [id, model.state])), instances };
    },
    dispose(): void {
      if (requests.signal.aborted) return;
      requests.abort();
      for (const tile of tiles) tile.group.removeFromParent();
      tiles.clear();
      for (const { template } of models.values()) if (template) disposeTemplate(template);
      models.clear();
    },
  };
}
