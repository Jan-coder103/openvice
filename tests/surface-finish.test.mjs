import { FOUNDATION_DIRT, FOUNDATION_GRASS } from '../src/world/foundation-verges.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry, MeshStandardMaterial } from 'three/webgpu';
import { buildFinishPixels, createSurfaceFinishes, FINISH_ATTRIBUTE, FINISH_SIZE, finishSample, modelFinish } from '../src/rendering/surface-texture.ts';
import { createRainPuddles } from '../src/rendering/rain-puddles.ts';
import { createRainSky } from '../src/rendering/rain-sky.ts';
import { buildIslandMesh } from '../src/world/island.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { FINISH, wallFinish } from '../src/world/surface-finish.ts';

test('finish channels are deterministic, periodic in two axes and near neutral on average', () => {
  const pixels = buildFinishPixels();
  assert.equal(pixels.byteLength, 64 * 1024);
  assert.deepEqual(pixels, buildFinishPixels());
  for (const [u, v] of [[.33,.79], [.001,.999], [-.21,2.4]]) {
    const target = finishSample(u,v);
    for (const shifted of [finishSample(u+1,v), finishSample(u,v-1)]) {
      assert.ok(target.every((n,i) => Math.abs(n-shifted[i]) < 1e-13));
    }
  }
  for (let channel = 0; channel < 4; channel++) {
    let sum = 0;
    const spread = new Set();
    for (let n = 0; n < FINISH_SIZE ** 2; n++) {
      const offset = n * 4;
      const value = pixels[offset + channel];
      spread.add(value); sum += value;
    }
    assert.ok(spread.size > 55);
    assert.ok(Math.abs(sum / FINISH_SIZE ** 2 - 127.5) < 10);
  }
  // No global-axis joint is baked into the concrete channel any more;
  // slab joints follow the local sidewalk frame (see below).
  const score = (column) => Array.from({ length: FINISH_SIZE }, (_, row) =>
    pixels[(row * FINISH_SIZE + column) * 4 + 3]).reduce((sum, v) => sum + v, 0) / FINISH_SIZE;
  assert.ok(Math.abs(score(0) - score(36)) < 20, 'no baked global joint');
});

test('pavement and plaster finish labels survive exact tile clipping', () => {
  const replacements = createSceneryPlan('island-v1').changes;
  const left = buildIslandMesh({ min: {x: 300,z: -220}, max: {x: 320,z: -200} }, 'tile', replacements);
  const right = buildIslandMesh({ min: {x: 320,z: -220}, max: {x: 340,z: -200} }, 'tile', replacements);
  for (const tile of [left, right]) {
    assert.equal(tile.finish.length, tile.positions.length / 3);
    assert.ok(tile.finish.includes(FINISH.sidewalk), 'streamed sidewalk uses the slab channel');
    for (const mesh of [tile, ...(tile.fallbacks ?? [])]) {
      if (!mesh.finish) continue;
      assert.equal(mesh.positions.length / 3, mesh.finish.length);
      for (let i=0; i<mesh.finish.length; i+=3) {
        // Foundation bands interpolate a shade weight, not a material.
        const first = mesh.finish[i];
        if (first >= FOUNDATION_GRASS) {
          const base = first >= FOUNDATION_DIRT ? FOUNDATION_DIRT : FOUNDATION_GRASS;
          for (const value of mesh.finish.subarray(i, i + 3)) assert.ok(value >= base && value <= base + 1);
        } else {
          assert.equal(first,mesh.finish[i+1]);
          assert.equal(first,mesh.finish[i+2]);
        }
      }
    }
  }
  const boundary = mesh => new Set(Array.from(mesh.finish).flatMap((f,i) =>
    mesh.positions[i*3] === 320 && f === FINISH.asphalt ? [mesh.positions[i*3+2]] : []));
  assert.ok(boundary(left).size > 0);
  assert.deepEqual(boundary(left), boundary(right));
  assert.equal(wallFinish([0,0,0],[1,0,0],[1,1,0]), FINISH.plasterXY);
  assert.equal(wallFinish([0,0,0],[0,0,1],[0,1,1]), FINISH.plasterZY);
  assert.equal(wallFinish([0,0,0],[1,0,0],[1,0,1]), FINISH.plain);
});

test('only approved facade and deck faces get the shared generated finish', () => {
  const ranch = 'single-storey-ranch-house-3880ea';
  const position = new Float32Array([0,1,1, 0,1,2, 0,2,1]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(position,3));
  geometry.setAttribute('normal',new BufferAttribute(new Float32Array([1,0,0,1,0,0,1,0,0]),3));
  geometry.setAttribute('color',new BufferAttribute(new Float32Array([.694,.584,.392,.694,.584,.392,.694,.584,.392]),3));
  assert.equal(modelFinish(ranch,1,0,1,0,.694,.584,.392), FINISH.plain);
  assert.equal(modelFinish(ranch,1,0,0,1,.091,.125,.153), FINISH.plain);
  const pier = 'pier-head-platform-63662b';
  assert.equal(modelFinish(pier,1.2,0,1,0,.398,.354,.299), FINISH.timber);
  assert.equal(modelFinish(pier,1.2,0,1,0,.076,.147,.06), FINISH.plain);
  const system = createSurfaceFinishes();
  const original = new MeshStandardMaterial({vertexColors:true, roughness:.85});
  let released = 0;
  original.addEventListener('dispose',() => released++);
  assert.equal(system.upgrade('other-model',original,[geometry]),original);
  assert.equal(geometry.hasAttribute(FINISH_ATTRIBUTE), false);
  const material = system.upgrade(ranch,original,[geometry]);
  assert.equal(material.isMeshStandardNodeMaterial,true);
  assert.equal(material.roughness,.85);
  assert.deepEqual([...geometry.getAttribute(FINISH_ATTRIBUTE).array],[4,4,4]);
  assert.deepEqual(geometry.getAttribute('position').array,position);
  assert.equal(released,1);
  assert.deepEqual(system.upgradedModels(),[ranch]);
  material.dispose(); geometry.dispose(); system.dispose();
  assert.deepEqual(system.upgradedModels(),[]);
});

test('F073 the wet mask is available to SSR without overriding the ordinary terrain output', () => {
  const finishes = createSurfaceFinishes(undefined, undefined, true, undefined, undefined, true,
    createRainPuddles(), createRainSky());
  try {
    assert.ok(finishes.reflectionMask?.isNode);
    assert.ok(finishes.terrainMaterial.outputNode?.isNode);
    assert.equal(finishes.terrainMaterial.mrtNode, null,
      'a mask-only MRT would replace the color output on Three’s normal framebuffer');
  } finally { finishes.dispose(); }
});

test('sidewalk slabs follow local along/across frame through curves and downtown', async () => {
  const { sidewalkSlabShade, SLAB_LENGTH } = await import('../src/world/surface-finish.ts');
  // CPU mirror: joints darker than slab centres, edges jointed too.
  assert.ok(sidewalkSlabShade(0, .5) < sidewalkSlabShade(SLAB_LENGTH / 2, .5) - .15);
  assert.ok(sidewalkSlabShade(SLAB_LENGTH / 2, 0) < sidewalkSlabShade(SLAB_LENGTH / 2, .5) - .15);
  assert.ok(sidewalkSlabShade(SLAB_LENGTH / 2, 1) < sidewalkSlabShade(SLAB_LENGTH / 2, .5) - .15);
  for (const bounds of [
    { min: { x: -60, z: -60 }, max: { x: -20, z: -20 } },      // curved local road
    { min: { x: 1180, z: -260 }, max: { x: 1220, z: -220 } },   // downtown avenue+cross
    { min: { x: -380, z: 60 }, max: { x: -340, z: 100 } },      // dead-end ring
  ]) {
    const tile = buildIslandMesh(bounds);
    assert.equal(tile.frame.length, tile.positions.length / 3 * 2);
    let sidewalk = 0;
    const across = new Set(), along = [];
    for (let i = 0; i < tile.finish.length; i++) {
      if (tile.finish[i] !== FINISH.sidewalk) continue;
      sidewalk++;
      const [a, c] = [tile.frame[i * 2], tile.frame[i * 2 + 1]];
      assert.ok(Number.isFinite(a) && c >= -.01 && c <= 1.01, `frame ${a},${c}`);
      across.add(Math.round(c * 20));
      along.push(a);
    }
    assert.ok(sidewalk > 50, `sidewalk vertices ${sidewalk}`);
    // Both edges and the middle of the walk are represented, and the
    // along coordinate runs over several slab lengths.
    assert.ok(across.has(0) && across.has(20), 'edge across values');
    assert.ok(Math.max(...along) - Math.min(...along) > SLAB_LENGTH * 2, 'along spans slabs');
  }
});

test('F150 city glazing uses exported window tags and reviewed zoning palette only', async()=>{
  const {catalogWindowFinish}=await import('../src/rendering/surface-texture.ts');
  const {Color}=await import('three/webgpu');
  assert.equal(catalogWindowFinish('procedural-hospital-main',6,0,2,0,0,0,0,0),FINISH.windowLit);
  assert.equal(catalogWindowFinish('procedural-hospital-main',7,0,2,0,0,0,0,0),FINISH.windowDark);
  const c=new Color('#34666d');const v=catalogWindowFinish('zoning-office-high-glass-harbour-offices',0,0,2,0,0,c.r,c.g,c.b);assert.ok(v===FINISH.windowLit||v===FINISH.windowDark);
  assert.equal(catalogWindowFinish('other-model',0,0,2,0,0,c.r,c.g,c.b),FINISH.plain);
  assert.equal(catalogWindowFinish('zoning-office-high-glass-harbour-offices',0,0,2,0,1,c.r,c.g,c.b),FINISH.plain);
});
