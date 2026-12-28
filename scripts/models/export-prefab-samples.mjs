import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, REVISION } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prefabArt } from '../../src/world/prefab-art.ts';
import { canonicalCatalogIds } from '../../src/assets/catalog-canonical.ts';

const { dependencies } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const expectedRevision = dependencies.three.split('.')[1];
if (REVISION !== expectedRevision) {
  throw new Error(`Prefab export requires Three.js r${expectedRevision}; installed r${REVISION}.`);
}

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(buffer => { this.result = buffer; this.onloadend(); });
  }
};

const check = process.argv.includes('--check');
const destination = process.argv.slice(2).find(value => value !== '--check');
if (!check && !destination) throw new Error('Provide an output directory for the review GLBs.');

const loader = new GLTFLoader();
const metadata = {};
const originalIndex = JSON.parse(await readFile(new URL('../../src/assets/catalog-prefab-bounds.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(await readFile(new URL('../../public/models/manifest.json', import.meta.url), 'utf8'));
const recipes = prefabArt;
for (const id of Object.keys(originalIndex)) {
  if (canonicalCatalogIds.has(id)) {
    const model = manifest.models.find(model => model.id === id);
    if (!model) throw new Error(`Missing canonical catalog asset: ${id}`);
    const bytes = await readFile(new URL(`../../public/${model.path}`, import.meta.url));
    const recorded = originalIndex[id];
    if (bytes.length !== recorded.bytes || createHash('sha256').update(bytes).digest('hex') !== recorded.sha256) throw new Error(`Canonical catalog asset changed: ${id}`);
    metadata[id] = recorded;
    if (destination) {
      await mkdir(destination, { recursive: true });
      const output = resolve(destination, `${id}.glb`);
      if (check) { if (!(await readFile(output)).equals(bytes)) throw new Error(`Canonical export changed: ${id}`); }
      else await writeFile(output, bytes);
    }
    continue;
  }
  const prefab = recipes[id];
  if (!prefab) throw new Error(`Missing parametric prefab recipe: ${id}`);
  const parts = new Map();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  prefab.emit((a, b, c, color, slot = 'body') => {
    let part = parts.get(slot);
    if (!part) {
      part = { positions: [], colors: [] };
      parts.set(slot, part);
    }
    const rgb = typeof color === 'string' ? new Color(color).toArray() : color;
    for (const point of [a, b, c]) {
      part.positions.push(...point);
      part.colors.push(...rgb);
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], point[axis]);
        max[axis] = Math.max(max[axis], point[axis]);
      }
    }
  });
  if (!parts.size) throw new Error(`Empty prefab: ${id}`);
  const pivot = prefab.anchor ?? (prefab.centered
    ? [(min[0] + max[0]) / 2, prefab.surface === 'water' ? 0 : min[1], (min[2] + max[2]) / 2]
    : [0, 0, 0]);
  const local = point => point.map((value, axis) => value - pivot[axis]);
  const model = new Group();
  model.name = id;
  for (const [slot, { positions, colors }] of parts) {
    for (let index = 0; index < positions.length; index++) positions[index] -= pivot[index % 3];
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    for (let index = 0; index < normals.count; index++) {
      if (normals.getX(index) === 0 && normals.getY(index) === 0 && normals.getZ(index) === 0)
        normals.setXYZ(index, 0, 1, 0);
    }
    const opacity = slot.startsWith('opacity-') ? Number(slot.slice('opacity-'.length)) / 100 : 1;
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 1,
      opacity, transparent: opacity < 1 }));
    mesh.name = slot;
    model.add(mesh);
  }
  const bytes = Buffer.from(await new GLTFExporter().parseAsync(model, { binary: true }));
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  for (const mesh of model.children) {
    const imported = scene.getObjectByName(mesh.name);
    for (const name of ['position', 'color', 'normal']) {
      const expected = mesh.geometry.getAttribute(name).array;
      const actual = imported?.geometry.getAttribute(name).array;
      if (!actual || actual.length !== expected.length || expected.some((value, index) => value !== actual[index])) {
        throw new Error(`Prefab export changed ${id}/${mesh.name}/${name}.`);
      }
    }
    imported.geometry.dispose();
    imported.material.dispose();
  }
  const round = values => values.map(value => Math.round(value * 1e6) / 1e6);
  metadata[id] = {
    category: prefab.category, origin: prefab.origin, frontYaw: prefab.frontYaw ?? null,
    min: round(local(min)), max: round(local(max)), access: prefab.access.map(local),
    collision: prefab.collision.map(box => ({ min: local(box.min), max: local(box.max) })),
    collisionMode: prefab.collisionMode ?? 'boxes', surface: prefab.surface ?? 'land',
    interior: prefab.interior ?? null, parameters: prefab.parameters ?? null,
    slots: [...parts.keys()], bytes: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  if (destination) {
    await mkdir(destination, { recursive: true });
    const output = resolve(destination, `${id}.glb`);
    if (check) {
      if (!(await readFile(output)).equals(bytes)) throw new Error(`Non-reproducible export: ${id}`);
    } else await writeFile(output, bytes);
  }
  for (const mesh of model.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

const index = new URL('../../src/assets/catalog-prefab-bounds.json', import.meta.url);
const serialized = JSON.stringify(metadata, null, 2) + '\n';
if (check) {
  if (await readFile(index, 'utf8') !== serialized) throw new Error('Procedural catalog geometry is stale.');
} else await writeFile(index, serialized);
