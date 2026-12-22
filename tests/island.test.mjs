import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGES, HARBOR, DOCK, DOCK_SPAWN, TOWN, ISLAND_BOUNDS, ISLAND_SECTIONS, ISLAND_PLACEMENT_GRID_SIZE, ISLAND_TILE_SIZE, JUNCTIONS, DISTRICT_BUILDINGS, buildIslandMesh, getTrafficLanePaths, sampleIsland, sampleLocalRoads, surfaceAt, curbHeightAt, CURB_HEIGHT } from '../src/world/island.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { createParkingPlan } from '../src/world/parking.ts';

// Authored coordinates below are written against the fixed 20 m placement
// grid, not the streaming tile size (40 m since D-137): a 40 m cell at
// (300,-260) reaches the quay, and cell(180,-140) no longer ends at the
// x=200 seam these assertions probe.
const cell = (x,z) => ({ min: { x, z }, max: { x:x+ISLAND_PLACEMENT_GRID_SIZE, z:z+ISLAND_PLACEMENT_GRID_SIZE } });
const triangles = mesh => Array.from({ length: mesh.positions.length / 9 }, (_, i) =>
  mesh.positions.slice(i * 9, i * 9 + 9));

test('F014 defines an original island and eight crossings', () => {
  assert.equal(ISLAND_SECTIONS.at(-1)[0] - ISLAND_SECTIONS[0][0], 800);
  const widths = ISLAND_SECTIONS.map(([, ,bay,ocean]) => ocean-bay);
  assert.ok(Math.max(...widths)>=245 && Math.max(...widths)<=300);
  assert.ok(widths[0]<50 && widths.at(-1)<50);
  assert.equal(JUNCTIONS.length,8);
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
  const water = buildIslandMesh(cell(300, -260));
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
      const outward = dir > 0 ? 2670 : 960;
      for(let i=0;i<outward;i++){
        sim.setCharacterVelocity(actor,{x:dir*4,z:0});sim.step();
        const {y}=sim.getPose(actor).position;
        assert.ok(y>0.86 && y<0.98,`bridge step ${i} must stay grounded (y=${y})`);
      }
      assert.ok(Math.abs(sim.getPose(actor).position.x-(to.x+(dir>0?10:dir)))<0.12);
      for(let i=0;i<(dir>0?375:240);i++){sim.setCharacterVelocity(actor,{x:-dir*4,z:0});sim.step();}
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
  assert.equal(surfaceAt({ x: 305, z: -235 }), 'water');
  assert.equal(surfaceAt({ x: -422, z: 116.5 }), 'asphalt');
});

test('boulevard junction mouths stay paved through the shoulder and sidewalk bands', () => {
  // The shoulder band and raised sidewalk used to paint across every
  // crossing mouth, cutting the side street off from the carriageway.
  for (const x of JUNCTIONS) {
    const { spine } = sampleIsland(x);
    for (const d of [-11, -10, 10, 11]) {
      assert.equal(surfaceAt({ x, z: spine + d }), 'asphalt', `mouth at ${x},${d}`);
      assert.equal(curbHeightAt({ x, z: spine + d }), 0, `curb at ${x},${d}`);
    }
  }
});

test('side-street turns at the town edges wrap the corner instead of stepping', () => {
  // The outer roads end exactly where their connector turns 90 degrees
  // toward the inner road (x 175 and x 347). The ribbons used to meet
  // in a stepped notch with the carriageway corner cut off; these
  // points sat on grass in the notch and are asphalt now.
  for (const point of [{ x: 173, z: -194 }, { x: 349, z: -206 }, { x: 350, z: -56 }]) {
    assert.equal(surfaceAt(point), 'asphalt', `corner at ${point.x},${point.z}`);
    assert.equal(curbHeightAt(point), 0, `curb at ${point.x},${point.z}`);
  }
  // The sidewalk wraps the outside of the turn as well.
  assert.equal(surfaceAt({ x: 172, z: -195 }), 'concrete');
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
  let walks = 0;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const [x, y, z] = mesh.positions.subarray(i, i + 3);
    if (x > 400 || Math.abs(y - (.032 + CURB_HEIGHT)) > 1e-5 || mesh.colors[i] !== linearRed('cb')) continue;
    const { bay, ocean } = sampleIsland(x);
    assert.ok(z >= bay - 0.02 && z <= ocean + 0.02, `sidewalk at ${x},${z} needs land`);
    walks++;
  }
  assert.ok(walks > 1000);
});

test('F016 landmarks and seeded storefronts and homes have unique, clear lots and concrete approaches', () => {
  const count = kind => DISTRICT_BUILDINGS.filter(plot => plot.kind === kind).length;
  assert.ok(count('house') >= 20);
  assert.ok(count('shop') >= 4);
  for (const kind of ['fuel-station', 'supermarket', 'marina']) assert.equal(count(kind), 1);
  assert.equal(new Set(DISTRICT_BUILDINGS.map(plot => plot.id)).size, DISTRICT_BUILDINGS.length);
  for (const [i, plot] of DISTRICT_BUILDINGS.entries()) {
    const { min, max } = plot.bounds;
    for (const neighbor of DISTRICT_BUILDINGS.slice(i + 1)) {
      const b = neighbor.bounds;
      assert.ok(min.x >= b.max.x || max.x <= b.min.x || min.z >= b.max.z || max.z <= b.min.z);
    }
    for (let x = min.x; x <= max.x; x += 0.5) {
      for (let z = min.z; z <= max.z; z += 0.5) {
        assert.notEqual(surfaceAt({ x, z }), 'water', plot.id);
        assert.notEqual(surfaceAt({ x, z }), 'asphalt', plot.id);
        assert.notEqual(surfaceAt({ x, z }), 'dirt', plot.id);
      }
    }
    const [a, b, c, d] = plot.approach;
    for (let t = 0.03; t <= .99; t += 0.1) {
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2 * (1 - t) + (c.z + d.z) / 2 * t;
      assert.equal(surfaceAt({ x, z }), 'concrete', plot.id);
    }
  }
});

test('F067 infill houses fill empty frontages while crossings and pull-offs stay clear', () => {
  const placed = id => DISTRICT_BUILDINGS.filter(plot => plot.id.startsWith(id + '-')).length;
  assert.ok(placed('north-west') >= 6 && placed('north-central') >= 5
    && placed('south-west') >= 5 && placed('south-central') >= 4
    && placed('ocean-back') >= 1 && placed('north-east') >= 1 && placed('south-east') >= 1,
    JSON.stringify(['north-west', 'north-central', 'south-west', 'south-central', 'ocean-back', 'north-east', 'south-east'].map(placed)));
  assert.ok(DISTRICT_BUILDINGS.filter(plot => plot.kind === 'house').length >= 70);
  // The infill blocks are appended, so every pre-existing plot ID and the
  // registered F066 ranch/shop art IDs survive unchanged.
  for (const id of ['fuel-station', 'supermarket', 'marina', 'harbor-west-1', 'harbor-west-3',
    'harbor-west-5', 'harbor-east-4', 'harbor-east-6', 'harbor-east-7', 'north-back-1',
    'south-front-2', 'central-2', 'western-1']) {
    assert(DISTRICT_BUILDINGS.some(plot => plot.id === id), id);
  }
  // Crossing sight lines: between the roads, no building footprint reaches the
  // walk width of any crossing. Ends are excluded: houses legitimately flank
  // the street ends where crossings meet the local roads.
  const lanes = new Map();
  for (const lane of getTrafficLanePaths()) {
    if (!lane.id.startsWith('crossing:')) continue;
    const [name, direction] = lane.id.split(':').slice(1);
    const pair = lanes.get(name) ?? {};
    pair[direction] = lane.points;
    lanes.set(name, pair);
  }
  for (const [name, { forward, reverse }] of lanes) {
    assert(forward && reverse, name);
    assert.equal(forward.length, reverse.length, name);
    const from = Math.floor(forward.length * .2), to = Math.ceil(forward.length * .8);
    for (let i = from; i < to; i++) {
      const center = { x: (forward[i].x + reverse[i].x) / 2, z: (forward[i].z + reverse[i].z) / 2 };
      for (const plot of DISTRICT_BUILDINGS) {
        const { min, max } = plot.bounds;
        assert(!(center.x >= min.x - 4.9 && center.x <= max.x + 4.9
          && center.z >= min.z - 4.9 && center.z <= max.z + 4.9),
          `${plot.id} blocks the crossing at ${name} ${center.x.toFixed(1)},${center.z.toFixed(1)}`);
      }
    }
  }
  // The approved pull-off sites that specs and the prop group drive remain.
  const parking = createParkingPlan('island-v1');
  for (const id of ['parked:4', 'parked:6', 'parked:7', 'parked:8']) {
    assert(parking.sites.some(site => site.id === id), id);
  }
});

test('district exteriors stream deterministically across seams and block walking at the supermarket wall', async () => {
  const market = DISTRICT_BUILDINGS.find(plot => plot.id === 'supermarket');
  const west = buildIslandMesh(cell(180, -140)), east = buildIslandMesh(cell(200, -140));
  const edge = mesh => new Set(triangles(mesh).flatMap(tri =>
    [0, 3, 6].filter(i => tri[i] === 200 && tri[i + 1] > .2).map(i => `${tri[i + 1]},${tri[i + 2]}`)));
  assert.ok(edge(west).size >= 4);
  assert.deepEqual(edge(west), edge(east));
  assert.deepEqual(east, buildIslandMesh(cell(200, -140)));

  await initializePhysicsDependency();
  const sim = createPhysicsSimulation(1 / 60);
  try {
    for (const x of [180, 200]) for (const z of [-140, -120]) {
      const mesh = buildIslandMesh(cell(x, z));
      sim.createStaticTriangleMesh(mesh.collider);
    }
    const start = { x: market.center.x, y: .92, z: market.bounds.max.z + 2 };
    const actor = sim.createCharacter(start, { x: .35, y: .9, z: .35 });
    for (let i = 0; i < 145; i++) {
      sim.setCharacterVelocity(actor, { x: 0, z: -4 });
      sim.step();
    }
    const landed = sim.getPose(actor).position;
    const wall = market.center.z + market.depth * .32;
    assert.ok(landed.z > wall && landed.z < wall + .5, JSON.stringify(landed));
    assert.ok(landed.y > .86 && landed.y < .98, JSON.stringify(landed));
  } finally { sim.dispose(); }
});

test('F017 classifies the beach, dock and tidal water independently of tile seams', () => {
  for (const x of [-200.001, -200, -199.999]) {
    const { ocean } = sampleIsland(x);
    assert.equal(surfaceAt({ x, z: ocean - 4 }), 'sand');
    assert.equal(surfaceAt({ x, z: ocean - 0.3 }), 'sand');
    assert.equal(surfaceAt({ x, z: ocean + 0.3 }), 'water');
  }
  assert.equal(surfaceAt(DOCK_SPAWN), 'concrete');
  for (const z of [-219.99, -220, -220.01, DOCK.shoulder, DOCK.tip + .2]) {
    assert.equal(surfaceAt({ x: DOCK.center, z }), 'wood');
  }
  assert.equal(surfaceAt({ x: DOCK.center, z: DOCK.tip - .2 }), 'water');
  assert.equal(surfaceAt({ x: DOCK.east + .2, z: -222 }), 'water');
  assert.equal(buildIslandMesh(cell(300, -260)).collider, null);
});

test('F017 the walking capsule crosses the quay and tile seam, stops at both railings and returns', async () => {
  await initializePhysicsDependency();
  const sim = createPhysicsSimulation(1 / 60);
  try {
    for (const x of [300, 320]) for (const z of [-260, -240, -220, -200]) {
      const result = buildIslandMesh(cell(x, z));
      if (result.collider) sim.createStaticTriangleMesh(result.collider);
    }
    const actor = sim.createCharacter(DOCK_SPAWN, { x: .35, y: .9, z: .35 });
    const walk = (x, z, ticks) => {
      for (let i = 0; i < ticks; i++) {
        sim.setCharacterVelocity(actor, { x, z });
        sim.step();
        const pos = sim.getPose(actor).position;
        assert.ok(pos.y > .86 && pos.y < .98, JSON.stringify(pos));
      }
      return sim.getPose(actor).position;
    };
    const tip = walk(0, -4, 420);
    assert.ok(tip.z > DOCK.tip && tip.z < DOCK.tip + .5, JSON.stringify(tip));
    const side = walk(4, 0, 170);
    assert.ok(side.x < DOCK.headEast && side.x > DOCK.headEast - .5, JSON.stringify(side));
    walk(-4, 0, 85);
    const quay = walk(0, 4, 345);
    assert.ok(quay.z > DOCK_SPAWN.z - .5, JSON.stringify(quay));
    assert.equal(surfaceAt(quay), 'concrete');
  } finally { sim.dispose(); }
});

function pavementAt(mesh, { x, z }) {
  const covers = [];
  for (let i = 0; i < mesh.positions.length; i += 9) {
    const t = mesh.positions.subarray(i, i + 9);
    if (t[1] < .019 || t[1] > .040 || t[1] !== t[4] || t[1] !== t[7]) continue;
    const cross = (a, b) => (t[b] - t[a]) * (z - t[a + 2]) - (t[b + 2] - t[a + 2]) * (x - t[a]);
    if ([cross(0, 3), cross(3, 6), cross(6, 0)].every(distance => distance < -1e-8)) {
      covers.push(mesh.colors.subarray(i, i + 3));
    }
  }
  return covers;
}

const linearRed = hex => {
  const srgb = parseInt(hex, 16) / 255;
  return Math.fround(((srgb + .055) / 1.055) ** 2.4);
};

test('paved junctions have one visible surface while all connectors remain continuous', () => {
  const paths = getTrafficLanePaths();
  for (const forward of paths.filter(({ id }) => /^(link|crossing):.*:forward$/.test(id))) {
    const reverse = paths.find(({ id }) => id === forward.id.replace('forward', 'reverse'));
    for (let i = 1; i < forward.points.length; i++) {
      const a = forward.points[i - 1], b = forward.points[i], c = reverse.points.at(-i), d = reverse.points.at(-1 - i);
      const point = { x: (a.x + b.x + c.x + d.x)/4 + .031, z: (a.z + b.z + c.z + d.z)/4 + .059 };
      const mesh = buildIslandMesh(cell(Math.floor(point.x / 20) * 20, Math.floor(point.z / 20) * 20));
      const covers = pavementAt(mesh, point);
      assert.equal(covers.length, 1, JSON.stringify({ route: forward.id, point }));
      assert.equal(surfaceAt(point), 'asphalt');
    }
  }
  for (const x of JUNCTIONS) {
    const point = { x: x + .031, z: sampleIsland(x).spine + .059 };
    const mesh = buildIslandMesh(cell(Math.floor(point.x / 20) * 20, Math.floor(point.z / 20) * 20));
    const covers = pavementAt(mesh, point);
    assert.equal(covers.length, 1);
    assert.equal(covers[0][0], linearRed('52'), 'the boulevard keeps its surface color at the crossing');
  }
});

test('paved side streets mask dirt entrances and the dirt court has no internal overdraw', () => {
  for (const [x, side] of [[-201, 0], [-188, 1], [-19, 0], [69, 1], [267, 1]]) {
    const point = { x: x + .19, z: sampleLocalRoads(x)[side] + .31 };
    const mesh = buildIslandMesh(cell(Math.floor(point.x / 20) * 20, Math.floor(point.z / 20) * 20));
    const tops = pavementAt(mesh, point);
    assert.equal(tops.length, 1);
    assert.equal(tops[0][0], linearRed('64'));
    assert.equal(surfaceAt(point), 'asphalt');
  }
  const point = { x: -180.7, z: -9.61 };
  const court = buildIslandMesh(cell(-200, -20));
  const tops = pavementAt(court, point);
  assert.equal(tops.length, 1);
  assert.equal(tops[0][0], linearRed('b9'));
  assert.equal(surfaceAt(point), 'dirt');
});

test('small slotted drains are flush and sparse on both boulevard shoulders', () => {
  for (const [x, side] of [[-373, -1], [-359, 1]]) {
    const z = sampleIsland(x).spine + side * 10.6;
    const mesh = buildIslandMesh(cell(Math.floor(x / 20)*20, Math.floor(z / 20)*20));
    const slot = { x: x + .011, z: z + .021 }, frame = { x: x + .057, z: z + .021 };
    const neighbor = { x: x + 3.021, z: sampleIsland(x + 3.021).spine + side * 10.6 };
    for (const [point, red] of [[slot, '48'], [frame, '63'], [neighbor, '8b']]) {
      const covers = pavementAt(mesh, point);
      assert.equal(covers.length, 1);
      assert.equal(covers[0][0], linearRed(red));
      assert.equal(surfaceAt(point), 'asphalt', 'decorations do not change handling');
    }
  }
});

test('F093 sidewalks rise one 14 cm curb above the carriageway and drop at crossings', () => {
  assert.equal(CURB_HEIGHT, .14, 'owner-doubled curb height');
  // x 210, not 200: the crossing mouth at x 203 rounds into the walk there.
  for (const x of [-200, 0, 210]) {
    const { spine } = sampleIsland(x);
    assert.equal(curbHeightAt({ x, z: spine + 5 }), 0, 'carriageway at grade');
    assert.equal(curbHeightAt({ x, z: spine + 11.8 }), CURB_HEIGHT, 'boulevard sidewalk raised');
    assert.equal(curbHeightAt({ x, z: spine - 11.8 }), CURB_HEIGHT, 'far sidewalk raised');
    assert.equal(curbHeightAt({ x, z: spine + 14 }), 0, 'verge at grade');
    const [north] = sampleLocalRoads(x);
    assert.equal(curbHeightAt({ x, z: north + 4 }), CURB_HEIGHT, 'local sidewalk raised');
    assert.equal(curbHeightAt({ x, z: north }), 0, 'local carriageway at grade');
  }
  // Where a connector carriageway crosses the boulevard walk, the curb drops.
  const junction = JUNCTIONS[4];
  const { spine } = sampleIsland(junction);
  let dropped = false;
  for (let dx = -8; dx <= 8 && !dropped; dx += .25) {
    const point = { x: junction + dx, z: spine + 11.8 };
    if (surfaceAt(point) === 'asphalt' && curbHeightAt(point) === 0) dropped = true;
  }
  assert.ok(dropped, 'crossing carriageway drops the curb');
  // The raised top and its face are in the tile mesh, above pavement grade.
  const mesh = buildIslandMesh(cell(-20, -20));
  let raised = 0;
  for (let i = 1; i < mesh.positions.length; i += 3) {
    if (Math.abs(mesh.positions[i] - (.032 + CURB_HEIGHT)) < 1e-6) raised++;
  }
  assert.ok(raised > 0, 'sidewalk top renders at curb height');
});

test('tile mesh profiling follows five build phases without changing terrain or collision', () => {
  const size = ISLAND_TILE_SIZE;
  const bounds = { min: { x: 28 * size, z: -6 * size }, max: { x: 29 * size, z: -5 * size } };
  const expected = buildIslandMesh(bounds);
  const phases = [];
  const measured = buildIslandMesh(bounds, 'tile', undefined, [], false, [], true, phase => phases.push(phase));
  assert.deepEqual(phases, ['ground', 'structures', 'foundations', 'parking', 'pack']);
  assert.ok(expected.positions.length && expected.collider?.indices.length);
  assert.deepEqual(measured, expected);
});

test('worn side-street paint covers local, rural, downtown and connector roads with gaps', async () => {
  const { WORN_PAINT, wornPaintPattern } = await import('../src/world/island.ts');
  // Faded, not boulevard-bright; centre dashes mostly missing, edges broken.
  assert.notEqual(WORN_PAINT.center, '#fff4dc');
  let centre = 0, edge = 0;
  for (let arc = 0; arc < 700; arc += .5) {
    const [c, left, right] = wornPaintPattern(arc, 11);
    if (c) centre++;
    if (left || right) edge++;
  }
  assert.ok(centre / 1400 > .15 && centre / 1400 < .55, `centre coverage ${centre / 1400}`);
  assert.ok(edge / 1400 > .4 && edge / 1400 < .95, `edge coverage ${edge / 1400}`);
  const linear = hex => [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  const worn = [linear(WORN_PAINT.center), linear(WORN_PAINT.edge)];
  const collect = bounds => {
    const out = [];
    for (let x = Math.floor(bounds.min.x / 40) * 40; x < bounds.max.x; x += 40)
      for (let z = Math.floor(bounds.min.z / 40) * 40; z < bounds.max.z; z += 40) {
        const mesh = buildIslandMesh({ min: { x, z }, max: { x: x + 40, z: z + 40 } });
        for (let i = 0; i < mesh.positions.length; i += 9) {
          const color = [mesh.colors[i], mesh.colors[i + 1], mesh.colors[i + 2]];
          if (worn.some(w => w.every((v, k) => Math.abs(v - color[k]) < 1e-6)))
            out.push([(mesh.positions[i] + mesh.positions[i + 3] + mesh.positions[i + 6]) / 3,
              (mesh.positions[i + 2] + mesh.positions[i + 5] + mesh.positions[i + 8]) / 3]);
        }
      }
    return out;
  };
  for (const [name, bounds] of Object.entries({
    local: { min: { x: -60, z: -70 }, max: { x: -20, z: -30 } },
    downtown: { min: { x: 1180, z: -270 }, max: { x: 1240, z: -210 } },
    rural: { min: { x: 750, z: -280 }, max: { x: 830, z: -200 } },
    connector: { min: { x: -90, z: -60 }, max: { x: -30, z: 0 } },
  })) assert.ok(collect(bounds).length > 40, `${name} worn paint present`);
  // No paint across the downtown junction box (cross 1206 x avenue -246).
  const junction = collect({ min: { x: 1190, z: -262 }, max: { x: 1222, z: -230 } })
    .filter(([x, z]) => Math.abs(x - 1206) < 6 && Math.abs(z + 246) < 6);
  assert.equal(junction.length, 0, 'junction stays unpainted');
});
