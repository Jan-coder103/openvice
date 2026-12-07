import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGES, HARBOR, TOWN, ISLAND_BOUNDS, ISLAND_SECTIONS, ISLAND_TILE_SIZE, JUNCTIONS, LANDMARKS, buildIslandMesh, sampleIsland, sampleLocalRoads, surfaceAt } from '../src/world/island.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';

const cell = (x,z) => ({ min: { x, z }, max: { x:x+ISLAND_TILE_SIZE, z:z+ISLAND_TILE_SIZE } });
const triangles = mesh => Array.from({ length: mesh.positions.length / 9 }, (_, i) =>
  mesh.positions.slice(i * 9, i * 9 + 9));

test('F014 defines an original island, eight crossings, and four reserved destinations', () => {
  assert.equal(ISLAND_SECTIONS.at(-1)[0] - ISLAND_SECTIONS[0][0], 800);
  const widths = ISLAND_SECTIONS.map(([, ,bay,ocean]) => ocean-bay);
  assert.ok(Math.max(...widths)>=245 && Math.max(...widths)<=300);
  assert.ok(widths[0]<50 && widths.at(-1)<50);
  assert.equal(JUNCTIONS.length,8);
  assert.deepEqual(LANDMARKS.map(item=>item.id),['fuel-station','supermarket','shops','marina']);
  for (const { x,z } of LANDMARKS) {
    const { bay,ocean }=sampleIsland(x);
    assert.ok(z>bay && z<ocean);
  }
  for(const x of JUNCTIONS) {
    const { bay,spine,ocean }=sampleIsland(x);
    assert.ok(spine-11>bay && spine+11<ocean);
  }
});

test('the northeast has two tiers of local roads and the harbor does not consume them', () => {
  for (let x = TOWN.west; x <= TOWN.east; x += 0.5) {
    const { bay, ocean, spine } = sampleIsland(x);
    const [outerNorth, innerNorth, innerSouth, outerSouth] = sampleLocalRoads(x);
    assert.ok(outerNorth - 2.7 > bay, `north local road needs land at x=${x}`);
    assert.ok(innerNorth - outerNorth > 16 && outerSouth - innerSouth > 13);
    assert.ok(innerNorth < spine - 11 && innerSouth > spine + 11);
    assert.ok(outerSouth + 2.7 < ocean);
  }
  assert.equal(sampleLocalRoads(TOWN.west - 1).length, 2);
  assert.equal(sampleLocalRoads(TOWN.east + 1).length, 2);
  const reach = sampleIsland(HARBOR.inspectionSpawn.x);
  assert.equal(reach.bay - reach.uncutBay, HARBOR.depth);
  assert.equal(sampleIsland(HARBOR.mouthWest).bay, sampleIsland(HARBOR.mouthWest).uncutBay);
  assert.equal(sampleIsland(HARBOR.mouthEast).bay, sampleIsland(HARBOR.mouthEast).uncutBay);
  const water = buildIslandMesh(cell(300, -240));
  assert.ok(water.positions.length > 0, 'harbor water is visible');
  assert.equal(water.collider, null, 'harbor water has no walkable floor');
});

test('the authored network has different block lengths and no road pavement over the coast', () => {
  const gaps = JUNCTIONS.slice(1).map((x, i) => x - JUNCTIONS[i]);
  assert.ok(Math.max(...gaps) - Math.min(...gaps) > 40);
  const deviations = [0, 0];
  for (let x = -280; x <= 100; x += 20) {
    const start = sampleLocalRoads(x - 30), center = sampleLocalRoads(x), end = sampleLocalRoads(x + 30);
    for (let i = 0; i < 2; i++) deviations[i] = Math.max(deviations[i], Math.abs(center[i] - (start[i] + end[i]) / 2));
  }
  assert.ok(deviations.every(value => value > 4), 'both local roads depart from straight chords');

  const mesh = buildIslandMesh(ISLAND_BOUNDS, 'overview');
  let roadVertices = 0;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const [x,y,z] = mesh.positions.subarray(i,i+3);
    if (x <= -400 || x >= 400 || y < .023 || y > .045
      || Math.abs(y - .035) < .0001 /* quay */) continue;
    const { bay, ocean } = sampleIsland(x);
    assert.ok(z >= bay - .02 && z <= ocean + .02, `street at ${x},${z} needs land`);
    roadVertices++;
  }
  assert.ok(roadVertices > 4000);
});

test('island tiles deterministically clip the same visual surface at a road seam', () => {
  const tile=cell(-20,0);
  const a=buildIslandMesh(tile), b=buildIslandMesh(cell(0,0));
  assert.deepEqual(a,buildIslandMesh(tile));
  const edge=(m)=>new Set(triangles(m).flatMap(t=>[0,3,6].filter(i=>t[i]===0).map(i=>[t[i+1],t[i+2]].join(','))));
  assert.deepEqual(edge(a),edge(b));
  const overview=buildIslandMesh(ISLAND_BOUNDS,'overview');
  assert.equal(overview.collider,null);
  assert.ok(overview.positions.length>2500);
  assert.equal(overview.positions.length,overview.colors.length);
  const water=buildIslandMesh(cell(-400,-180));
  assert.equal(water.positions.length,0);
  assert.equal(water.collider,null);
});

test('Rapier walks across both bridge approaches and blocks the deck edge', async () => {
  await initializePhysicsDependency();
  for(const { from,to } of BRIDGES) {
    const sim=createPhysicsSimulation(1/60);
    try {
      const dir=Math.sign(to.x-from.x);
      for(let x=Math.floor((Math.min(from.x,to.x)-18)/20)*20;x<Math.max(from.x,to.x)+18;x+=20){
        for(let z=Math.floor((from.z-28)/20)*20;z<from.z+28;z+=20){
          const mesh=buildIslandMesh(cell(x,z));
          if(mesh.collider) sim.createStaticTriangleMesh(mesh.collider);
        }
      }
      const actor=sim.createCharacter({x:from.x-dir*8,y:0.92,z:from.z},{x:0.35,y:0.9,z:0.35});
      for(let i=0;i<960;i++){
        sim.setCharacterVelocity(actor,{x:dir*4,z:0});sim.step();
        const {y}=sim.getPose(actor).position;
        assert.ok(y>0.86 && y<0.98,`bridge step ${i} must stay grounded (y=${y})`);
      }
      assert.ok(Math.abs(sim.getPose(actor).position.x-(to.x+dir))<0.12);
      for(let i=0;i<240;i++){sim.setCharacterVelocity(actor,{x:-dir*4,z:0});sim.step();}
      assert.ok(Math.abs(sim.getPose(actor).position.x-(to.x-dir*15))<0.15);
      for(let i=0;i<270;i++){sim.setCharacterVelocity(actor,{x:0,z:4});sim.step();}
      assert.ok(sim.getPose(actor).position.z<to.z+12, JSON.stringify({from,to,pose:sim.getPose(actor)}));
      assert.ok(sim.getPose(actor).position.z>to.z+11);
      assert.ok(sim.getPose(actor).position.y>0.86);
    } finally { sim.dispose(); }
  }
});

test('F015 surface queries use the same material on both sides of world tile seams', () => {
  for (const x of [-20.001, -20, -19.999, 19.999, 20, 20.001]) {
    const { spine } = sampleIsland(x);
    assert.equal(surfaceAt({ x, z: spine + 5 }), 'asphalt');
    assert.equal(surfaceAt({ x, z: spine + 11.8 }), 'concrete');
    assert.equal(surfaceAt({ x, z: spine + 14 }), 'grass');
  }
  assert.equal(surfaceAt({ x: -181, z: -9 }), 'dirt');
  assert.equal(surfaceAt({ x: -180, z: -9 }), 'dirt');
  assert.equal(surfaceAt({ x: -179, z: -9 }), 'dirt');
  assert.equal(surfaceAt({ x: 310, z: -235 }), 'water');
  assert.equal(surfaceAt({ x: -422, z: 116.5 }), 'asphalt');
});

test('the harbor-side sidewalk joins the quay without an offshore strip or a grass gap', () => {
  for (let x = 317; x <= 321; x += 0.125) {
    const { bay } = sampleIsland(x);
    const roadEdge = sampleLocalRoads(x)[0] - 2.7;
    for (let z = bay + 0.02; z < roadEdge - 0.02; z += 0.1) {
      assert.equal(surfaceAt({ x, z }), 'concrete', `walkway gap at ${x},${z}`);
    }
    assert.equal(surfaceAt({ x, z: bay - 0.02 }), 'water');
  }
  const mesh = buildIslandMesh(ISLAND_BOUNDS, 'overview');
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const [x, y, z] = mesh.positions.subarray(i, i + 3);
    if (Math.abs(y - .020) > 1e-5 && Math.abs(y - .021) > 1e-5) continue;
    const { bay, ocean } = sampleIsland(x);
    assert.ok(z >= bay - 0.02 && z <= ocean + 0.02, `sidewalk at ${x},${z} needs land`);
  }
});
