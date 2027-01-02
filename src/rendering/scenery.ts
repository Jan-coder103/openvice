import type { ModelTracer } from '../profiling/trace.ts';
import { disposeMaterialTemplate, instancedMaterialTemplate, type PrepareMaterial } from './material-warmup.ts';
import { paintVehicleGeometry } from './vehicle-paint.ts';
import { Group, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, Euler, Color, DoubleSide, BufferAttribute } from 'three/webgpu';
import type { BufferGeometry, Material, Mesh } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AssetRegistry } from '../assets/index';
import type { createSurfaceFinishes } from './surface-texture';
import type { SceneryModel, SceneryPlacement } from '../world/scenery';

const spinAxes = { 'rotor-main': new Vector3(0, 1, 0), 'rotor-tail': new Vector3(1, 0, 0),
  propeller: new Vector3(0, 0, 1) };
type Spin = { axis: Vector3; pivot: Vector3; rate: number };
type Part = { geometry: BufferGeometry; material: Material; spin?: Spin };
function release(parts: readonly Part[]): void {
  new Set(parts.map(part => part.material)).forEach(m => m.dispose());
  new Set(parts.map(part => part.geometry)).forEach(g => g.dispose());
}

// The authored dock already has collision-aligned rails. Keep only the GLB deck.
export function trimFaces(geometry: BufferGeometry, trim: SceneryPlacement['trim']): void {
  if (!trim) return;
  const positions = geometry.getAttribute('position');
  const indices = geometry.getIndex();
  const keep: number[] = [];
  for (let i = 0; i + 2 < (indices?.count ?? positions.count); i += 3) {
    const tri = [i, i + 1, i + 2].map(n => indices ? indices.getX(n) : n);
    if (tri.every(n => positions.getY(n) <= 1.201)) keep.push(...tri);
  }
  geometry.setIndex(keep);
}

function prepare(source: Object3D, trim: SceneryPlacement['trim'], finish: (source: Material, chunks: readonly BufferGeometry[]) => Material, catalogArt=false,cityBuilding=false): Part[] {
  source.updateMatrixWorld(true);
  const groups = new Map<Material, BufferGeometry[]>();
  const originals = new Set<BufferGeometry>();
  const spinning: { geometry: BufferGeometry; material: Material; spin: Spin }[] = [];
  source.traverse(object => {
    const mesh = object as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    originals.add(mesh.geometry);
    const geometry = mesh.geometry.clone();
    if(catalogArt&&((mesh as Mesh&{isSkinnedMesh?:boolean}).isSkinnedMesh||mesh.morphTargetInfluences?.some(v=>v!==0))){
      const p=geometry.getAttribute('position'),v=new Vector3();
      for(let i=0;i<p.count;i++){mesh.getVertexPosition(i,v);p.setXYZ(i,v.x,v.y,v.z);}
      geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');geometry.morphAttributes={};geometry.computeVertexNormals();
    }
    geometry.applyMatrix4(mesh.matrixWorld);
    if(cityBuilding){const marker=new Float32Array(geometry.getAttribute('position').count);if(mesh.name==='finish-6')marker.fill(6);else if(mesh.name==='finish-7')marker.fill(7);geometry.setAttribute('catalogWindowFinish',new BufferAttribute(marker,1));}
    trimFaces(geometry, trim);
    const pivot = mesh.parent;
    if (pivot && Object.hasOwn(spinAxes, pivot.name)) {
      spinning.push({ geometry, material: mesh.material, spin: {
        axis: spinAxes[pivot.name as keyof typeof spinAxes], pivot: new Vector3().setFromMatrixPosition(pivot.matrixWorld),
        rate: pivot.name === 'rotor-main' ? 18 : 46,
      } });
      return;
    }
    const existing = groups.get(mesh.material);
    if (existing) existing.push(geometry);
    else groups.set(mesh.material, [geometry]);
  });
  const result: Part[] = [...spinning];
  for (const [material, group] of groups) {
    const nonempty = group.filter(geometry => !geometry.index || geometry.index.count > 0);
    group.filter(geometry => !nonempty.includes(geometry)).forEach(geometry => geometry.dispose());
    if (!nonempty.length) { material.dispose(); continue; }
    const surface = finish(material, nonempty);
    const combined = nonempty.length > 1 ? mergeGeometries(nonempty) : null;
    if (combined) nonempty.forEach(geometry => geometry.dispose());
    for (const geometry of combined ? [combined] : nonempty) result.push({ geometry, material: surface });
  }
  originals.forEach(g => g.dispose());
  return result;
}

export type ScenerySnapshot = {
  readonly models: Readonly<Partial<Record<SceneryModel, 'loading' | 'ready' | 'unavailable'>>>;
  readonly placed: readonly string[];
  readonly fallbackPieces: number;
};
export const emptyScenerySnapshot: ScenerySnapshot = { models: {}, placed: [], fallbackPieces: 0 };

export function createSceneryLayer(parent: Object3D, registry: AssetRegistry, finish?: ReturnType<typeof createSurfaceFinishes>['upgrade'], trace?: () => ModelTracer | undefined, batchStatic = true, warmup?: PrepareMaterial, cityCatalogArt = false,
    cityBuildings?: {
      /** Occlusion-bubble mask for resident building materials. */
      occlusionMask?: (material: Material) => void;
      /** Resident GLB roof triangles (world space) for rain shelter;
       * null when the building leaves residency. */
      buildingRoof?: (id: string, triangles: Float32Array | null) => void;
    }) {
  type Cache = { state: 'loading' | 'ready' | 'unavailable'; parts?: readonly Part[]; template?: Group };
  type Transform = { position: SceneryPlacement['position']; yaw: number; spin?: number; lean?: number; pitch?: number };
  type Entry = { placement: SceneryPlacement; references: number; hidden?: boolean; paint?: string; original?: readonly Part[]; painted?: BufferGeometry[]; instance?: Group; batch?: Batch; transform?: Transform; spinners?: { mesh: InstancedMesh; spin: Spin }[] };
  type Batch = { key: string; members: Set<Entry>; parts: readonly Part[]; meshes: InstancedMesh[] };
  const batches = new Map<string, Batch>(), dirtyBatches = new Set<Batch>();
  const staticTransform = new Object3D();
  const transformMatrix = (pose: Transform) => new Matrix4().compose(
    new Vector3(...pose.position), new Quaternion().setFromEuler(new Euler(-(pose.pitch ?? 0), pose.yaw, pose.lean ?? 0, 'YXZ')),
    new Vector3(1, 1, 1));
  const assets = new Map<string, Cache>();
  const cacheKey=({model,trim}:SceneryPlacement)=>cityCatalogArt&&trim?model+':'+trim:model;
  const entries = new Map<string, Entry>();
  const fallbacks = new Map<string, Set<Mesh>>();
  const abort = new AbortController();
  let optionalVisible = true;
  const spinMatrix = new Matrix4(), pivotOffset = new Vector3();
  function rotateParts(entry: Entry, phase: number): void {
    for (const { mesh, spin } of entry.spinners ?? []) {
      spinMatrix.makeRotationAxis(spin.axis, phase * spin.rate);
      pivotOffset.copy(spin.pivot).applyMatrix4(spinMatrix).negate().add(spin.pivot);
      mesh.matrix.copy(spinMatrix.setPosition(pivotOffset));
      mesh.matrixWorldNeedsUpdate = true;
    }
  }
  function clearBatch(batch: Batch): void {
    for (const mesh of batch.meshes) { mesh.removeFromParent(); mesh.dispose(); }
    batch.meshes = [];
  }
  function flushBatches(): void {
    for (const batch of dirtyBatches) {
      clearBatch(batch);
      if (!batch.members.size) { batches.delete(batch.key); continue; }
      const members = [...batch.members];
      for (const part of batch.parts) {
        const mesh = new InstancedMesh(part.geometry, part.material, members.length);
        for (const [i, { placement }] of members.entries()) {
          staticTransform.position.set(...placement.position);
          staticTransform.rotation.set(0, placement.yaw, 0, 'YXZ');
          staticTransform.scale.set(...placement.scale);
          staticTransform.updateMatrix();
          mesh.setMatrixAt(i, staticTransform.matrix);
        }
        mesh.userData.traceAssetId = members[0]!.placement.model;
        mesh.userData.traceSubjectId = `static-batch:${batch.key}`;
        mesh.computeBoundingSphere();
        mesh.castShadow = mesh.receiveShadow = true;
        parent.add(mesh);
        batch.meshes.push(mesh);
      }
    }
    dirtyBatches.clear();
  }
  function attach(entry: Entry, parts: readonly Part[]): void {
    const { placement } = entry;
    if (cityBuildings?.buildingRoof && registry.getModel(placement.model).category === 'buildings') {
      // Upward roof triangles of the actual GLB, transformed to world
      // space: rain shelter follows the resident roof, not a bounds box.
      const [px, py, pz] = placement.position;
      const [sx, sy, sz] = placement.scale;
      const c = Math.cos(placement.yaw), sn = Math.sin(placement.yaw);
      const out: number[] = [];
      for (const part of parts) {
        const position = part.geometry.getAttribute('position');
        const index = part.geometry.getIndex();
        const count = index ? index.count : position.count;
        for (let i = 0; i + 2 < count; i += 3) {
          const ids = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
          const local = ids.map(id => [position.getX(id) * sx,
            position.getY(id) * sy, position.getZ(id) * sz] as const);
          if (Math.min(...local.map(v => v[1])) < 1.8) continue;
          const [a, b, d] = local as [(typeof local)[0], (typeof local)[0], (typeof local)[0]];
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
          const ny = uz * vx - ux * vz;
          const len = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) || 1;
          if (ny / len < .3) continue;
          for (const [x, y, z] of local)
            out.push(px + x * c + z * sn, py + y, pz - x * sn + z * c);
        }
      }
      if (out.length) cityBuildings.buildingRoof(placement.id, Float32Array.from(out));
    }
    const key = batchStatic && placement.staticBatch;
    if (key && !placement.optional && parts.every(p => !p.spin && !p.material.transparent && (!('transmission' in p.material) || p.material.transmission === 0))) {
      const batch = batches.get(key) ?? { key, members: new Set<Entry>(), parts, meshes: [] };
      batches.set(key, batch);
      batch.members.add(entry);
      entry.batch = batch;
      dirtyBatches.add(batch);
      fallbacks.get(placement.id)?.forEach(fallback => { fallback.visible = false; });
      return;
    }
    const instance = new Group();
    instance.visible = !entry.hidden && (!placement.optional || optionalVisible);
    entry.original = parts;
    const transform = entry.transform ?? placement;
    instance.position.set(...transform.position);
    instance.rotation.set(-('pitch' in transform ? transform.pitch ?? 0 : 0), transform.yaw, 'lean' in transform ? transform.lean ?? 0 : 0, 'YXZ');
    instance.scale.set(...placement.scale);
    for (const part of parts) {
      // Even count-one meshes own removable instance resources; identical
      // placements share the decoded material and source geometry.
      const colored = entry.paint && paintVehicleGeometry(part.geometry, placement.model, entry.paint);
      if (colored) (entry.painted ??= []).push(colored);
      const mesh = new InstancedMesh(colored || part.geometry, part.material, 1);
      mesh.userData.traceAssetId = placement.model;
      mesh.userData.traceSubjectId = placement.id;
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = true;
      instance.add(mesh);
      if (part.spin) {
        mesh.matrixAutoUpdate = false;
        (entry.spinners ??= []).push({ mesh, spin: part.spin });
      }
    }
    entry.instance = instance;
    rotateParts(entry, entry.transform?.spin ?? 0);
    parent.add(instance);
    fallbacks.get(placement.id)?.forEach(fallback => { fallback.visible = false; });
  }
  function detach(entry: Entry): void {
    if (cityBuildings?.buildingRoof
      && registry.getModel(entry.placement.model).category === 'buildings')
      cityBuildings.buildingRoof(entry.placement.id, null);
    if (entry.batch) {
      entry.batch.members.delete(entry);
      dirtyBatches.add(entry.batch);
      delete entry.batch;
      fallbacks.get(entry.placement.id)?.forEach(fallback => { fallback.visible = true; });
      return;
    }
    const instance = entry.instance;
    if (!instance) return;
    instance.removeFromParent();
    for (const child of instance.children) (child as InstancedMesh).dispose();
    instance.clear();
    for (const geometry of entry.painted ?? []) geometry.dispose();
    delete entry.painted;
    delete entry.instance;
    delete entry.spinners;
    fallbacks.get(entry.placement.id)?.forEach(fallback => { fallback.visible = !entry.hidden; });
  }
  function load(placement: SceneryPlacement) {
    const {model,trim}=placement,key=cacheKey(placement);
    const existing = assets.get(key);
    if (existing) return existing;
    const result: Cache = { state: 'loading' };
    assets.set(key, result);
    void (async () => {
      try {
        const modelRecord = registry.getModel(model);
        if (!cityCatalogArt && modelRecord.category !== 'buildings' && modelRecord.category !== 'vehicles/land' && modelRecord.category !== 'vehicles/water' && modelRecord.category !== 'vehicles/air'
          && !modelRecord.category.startsWith('props/')) throw new Error('Unapproved scenery category.');
        const report = modelRecord.category === 'buildings' ? trace?.() : undefined;
        const download = report?.span();
        const [{ GLTFLoader }, bytes] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          fetch(registry.getModelUrl(model), { signal: abort.signal }).then(async response => {
            if (!response.ok) throw new Error(`Scenery request failed: HTTP ${response.status}.`);
            const bytes = await response.arrayBuffer();
            if (download) report?.event('building-download', model, download);
            return bytes;
          }),
        ]);
        if (abort.signal.aborted) return;
        const decode = report?.span();
        const { scene } = await new GLTFLoader().parseAsync(bytes, '');
        if (decode) report?.event('building-decode', model, decode);
        const prepareSpan = report?.span();
        // Original vehicles face -Z; gameplay vehicle poses face +Z.
        if (model === 'codex-sport-motorbike') scene.rotateY(Math.PI);
        // Original lens colors must not imply three simultaneous active lamps.
        if (model === 'traffic-light-5e5ae6') scene.traverse(object => {
          const mesh = object as Mesh;
          if (!mesh.isMesh) return;
          const positions = mesh.geometry.getAttribute('position'), colors = mesh.geometry.getAttribute('color');
          if (!colors) return;
          for (let i=0;i<positions.count;i++) if (Math.abs(positions.getX(i))<.121 &&
            positions.getY(i)>2.17 && positions.getY(i)<3.05 && positions.getZ(i)>.138 && positions.getZ(i)<.153)
            colors.setXYZ(i,.008,.012,.014);
        });
        if(cityCatalogArt&&modelRecord.id==='procedural-airport-hangar')scene.traverse(o=>{const mesh=o as Mesh;if(mesh.isMesh)for(const m of [mesh.material].flat())m.side=DoubleSide;});
        const parts = prepare(scene, trim, (material, geometry) => {
          const upgraded = finish?.(model, material, geometry, cityCatalogArt&&modelRecord.category.startsWith('buildings')) ?? material;
          if (cityBuildings?.occlusionMask && modelRecord.category === 'buildings')
            cityBuildings.occlusionMask(upgraded);
          return upgraded;
        }, cityCatalogArt,cityCatalogArt&&modelRecord.category.startsWith('buildings'));
        if (prepareSpan) report?.event('building-prepare', model, prepareSpan);
        if (abort.signal.aborted) { release(parts); return; }
        if (!parts.length) throw new Error('No usable scenery parts.');
        if (warmup) {
          const template = instancedMaterialTemplate(model, parts, true);
          await warmup(model, template);
          if (abort.signal.aborted) { disposeMaterialTemplate(template); release(parts); return; }
          result.template = template;
        }
        const install = report?.span();
        result.parts = parts;
        for (const entry of entries.values()) if (cacheKey(entry.placement) === key) attach(entry, parts);
        flushBatches();
        result.state = 'ready';
        if (install) report?.event('building-install', model, install);
      } catch {
        for (const entry of entries.values()) if (cacheKey(entry.placement) === key) detach(entry);
        flushBatches();
        if (result.template) { disposeMaterialTemplate(result.template); delete result.template; }
        if (result.parts) { release(result.parts); delete result.parts; }
        result.state = 'unavailable';
      }
    })();
    return result;
  }

  return {
    addTile(placements: readonly SceneryPlacement[], pieces: ReadonlyMap<string, Mesh>) {
      if (abort.signal.aborted) return { dispose() {} };
      for (const [id, piece] of pieces) {
        const siblings = fallbacks.get(id) ?? new Set<Mesh>();
        siblings.add(piece);
        fallbacks.set(id, siblings);
        const entry = entries.get(id);
        piece.visible = !entry?.instance && !entry?.batch;
      }
      for (const placement of placements) {
        let entry = entries.get(placement.id);
        if (entry) { entry.references++; continue; }
        entry = { placement, references: 1 };
        entries.set(placement.id, entry);
        const { parts } = load(placement);
        if (parts) {
          const report = trace?.();
          const install = report?.span();
          attach(entry, parts);
          if (install && registry.getModel(placement.model).category === 'buildings')
            report?.event('building-install', placement.model, install);
        }
      }
      flushBatches();
      let removed = false;
      return { dispose() {
        if (removed) return;
        removed = true;
        for (const [id, piece] of pieces) {
          const siblings = fallbacks.get(id);
          siblings?.delete(piece);
          if (!siblings?.size) fallbacks.delete(id);
        }
        for (const { id } of placements) {
          const entry = entries.get(id);
          if (!entry || --entry.references > 0) continue;
          detach(entry);
          entries.delete(id);
        }
        flushBatches();
      } };
    },
    /** Inspect actual loaded art (not the requested transform). */
    vehicleArtPose(id:string){
      const instance=entries.get(id)?.instance;
      return instance?.visible?{x:instance.position.x,y:instance.position.y,z:instance.position.z}:null;
    },
    moveVehicle(id: string, transform: Transform): void {
      const entry = entries.get(id);
      if (!entry?.placement.movable) return;
      const before = entry.transform;
      const unmoved = before && before.yaw === transform.yaw && before.lean === transform.lean && before.pitch === transform.pitch && before.position.every((n, i) => n === transform.position[i]);
      if (unmoved && before.spin === transform.spin) return;
      entry.transform = transform;
      if (entry.instance) {
        entry.instance.position.set(...transform.position);
        entry.instance.rotation.set(-('pitch' in transform ? transform.pitch ?? 0 : 0), transform.yaw, 'lean' in transform ? transform.lean ?? 0 : 0, 'YXZ');
        rotateParts(entry, entry.transform?.spin ?? 0);
      }
      const pieces = fallbacks.get(id);
      if (pieces?.size && !unmoved) {
        // Original fallback vertices are in world coordinates. Transform even
        // when the GLB has not loaded, so a moving collider is never invisible.
        const delta = transformMatrix(transform).multiply(transformMatrix(entry.placement).invert());
        for (const piece of pieces) {
          piece.matrixAutoUpdate = false;
          piece.matrix.copy(delta);
          piece.matrixWorldNeedsUpdate = true;
        }
      }
    },
    hideVehicle(id: string): void {
      const entry = entries.get(id);
      if (!entry) return;
      entry.hidden = true;
      if (entry.instance) entry.instance.visible = false;
      fallbacks.get(id)?.forEach(fallback => { fallback.visible = false; });
    },
    paintVehicle(id: string, paint: string): void {
      const entry = entries.get(id);
      if (!entry || entry.paint === paint) return;
      entry.paint = paint;
      const color = new Color(paint);
      for (const mesh of fallbacks.get(id) ?? []) {
        const attribute = mesh.geometry.getAttribute('color');
        if (attribute) {
          for (let i=0; i<attribute.count; i++) attribute.setXYZ(i, color.r, color.g, color.b);
          attribute.needsUpdate = true;
        } else if (!Array.isArray(mesh.material) && 'color' in mesh.material && mesh.material.color instanceof Color) {
          mesh.material.color.copy(color);
        }
      }
      if (entry.instance && entry.original) {
        const parts = entry.original;
        detach(entry);
        attach(entry, parts);
      }
    },
    setOptionalVisible(visible: boolean): void {
      optionalVisible = visible;
      for (const { placement, instance, hidden } of entries.values()) {
        if (placement.optional && instance) instance.visible = !hidden && visible;
      }
    },
    snapshot(): ScenerySnapshot {
      return { models: Object.fromEntries([...assets].map(([id, asset]) => [id, asset.state])),
        placed: [...entries].filter(([, entry]) => (entry.batch || entry.instance?.visible)).map(([id]) => id).sort(),
        fallbackPieces: [...fallbacks.values()].reduce((sum, pieces) =>
          sum + [...pieces].filter(piece => piece.visible).length, 0) };
    },
    dispose(): void {
      if (abort.signal.aborted) return;
      abort.abort();
      for (const entry of entries.values()) detach(entry);
      flushBatches();
      entries.clear();
      fallbacks.clear();
      for (const { parts, template } of assets.values()) {
        if (template) disposeMaterialTemplate(template);
        if (parts) release(parts);
      }
      assets.clear();
    },
  };
}
