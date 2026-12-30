import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixedAmbientScenes } from '../src/gameplay/ambient-scenes.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { isInsideBuildingSolid, surfaceAt } from '../src/world/island.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createVegetationPlanner } from '../src/world/vegetation.ts';
import { ROADSIDE_FIXTURES, CAFE_PATIO, overlapsRetail } from '../src/world/retail-fixtures.ts';

const expand = ({ min, max }, metres) => ({
  min: { x: min.x - metres, z: min.z - metres }, max: { x: max.x + metres, z: max.z + metres },
});
const supported = (point, site) => {
  // The motel cast walks its paved courtyard, so asphalt supports it there.
  const kinds = ['wind-farm-crew', 'quarry-crew'].includes(site?.id) ? ['dirt']
    : ['palms-motel', 'town-hospital', 'portside-works', 'courthouse-complex'].includes(site?.id) ? ['grass', 'sand', 'concrete', 'asphalt'] : site?.id === 'palm-ridge-summit' ? ['wood'] : site?.id === 'heron-reservoir' ? ['wood', 'dirt'] : ['grass', 'sand', 'concrete'];
  assert.ok(kinds.includes(surfaceAt(point)), JSON.stringify(point));
  assert.equal(isInsideBuildingSolid(point, .18), false, JSON.stringify(point));
};

test('F080/F090/F116/F117/F121/F122/F123/F124/F125/F126/F127/F128 fixed scenes have sixteen sites with supported off-road props and continuous bounded cast paths', () => {
  assert.equal(FIXED_AMBIENT_SITES.length, 16);
  const roles = new Set();
  const scenery = createSceneryPlan('island-v1').placements;
  const vegetation = createVegetationPlanner('island-v1');
  for (const site of FIXED_AMBIENT_SITES) {
    for (const placement of [...scenery, ...ROADSIDE_FIXTURES, CAFE_PATIO]) {
      // The hospital grounds author their ambulance and share the
      // promenade furniture where the F092 band crosses the garden.
      if (site.id === 'town-hospital' && (placement.id === 'hospital:ambulance'
        || placement.id.startsWith('promenade:'))) continue;
      // The Portside cast works around its own authored vehicles.
      if (site.id === 'portside-works' && placement.id.startsWith('portside:')) continue;
      // The courthouse cast works around its own yard cruisers.
      if (site.id === 'courthouse-complex' && placement.id.startsWith('courthouse:')) continue;
      // The summit cast stands among its own deck benches.
      if (site.id === 'palm-ridge-summit' && placement.id.startsWith('palm-ridge:')) continue;
      // The reservoir cast stands among its own benches and cars.
      if (site.id === 'heron-reservoir' && placement.id.startsWith('reservoir:')) continue;
      assert.equal(overlapsRetail(placement.bounds, site.bounds), false, site.id + ' ' + placement.id);
    }
    for (const plant of vegetation(expand(site.bounds, 6))) {
      // Authored summit palms frame the deck by design.
      if (site.id === 'palm-ridge-summit' && plant.id.startsWith('palm-ridge:')) continue;
      // Authored levee palms frame the reservoir by design.
      if (site.id === 'heron-reservoir' && plant.id.startsWith('reservoir:')) continue;
      assert.equal(overlapsRetail(plant.clearance, site.bounds), false, site.id + ' ' + plant.id);
    }
    for (const prop of site.boxes) {
      assert.equal(prop.solid, false);
      for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        const point = { x: prop.position.x + prop.halfExtents.x * x, z: prop.position.z + prop.halfExtents.z * z };
        supported(point, site);
      }
    }
    let previous;
    for (let n = 0; n < 180; n++) {
      const current = site.sample(n / 15);
      assert.ok(current.length >= 2 && current.length <= 6);
      for (const [i, actor] of current.entries()) {
        const { pose } = actor;
        roles.add(actor.role);
        assert.ok(pose.x >= site.bounds.min.x && pose.x <= site.bounds.max.x
          && pose.z >= site.bounds.min.z && pose.z <= site.bounds.max.z, actor.id);
        supported(pose, site);
        if (previous) {
          assert.equal(actor.id, previous[i].id);
          const prior = previous[i].pose;
          assert.ok(Math.hypot(pose.x - prior.x, pose.z - prior.z) < .35, actor.id);
        }
      }
      previous = current;
    }
  }
  assert.deepEqual([...roles], ['musician', 'listener', 'vendor', 'shopper', 'beachgoer', 'jogger', 'child', 'officer']);
});

test('F080 leases at most one ready scene, retains visible fixtures and releases all handles', () => {
  let fixtures = 0, ready = false;
  const actors = new Map();
  const runtime = createFixedAmbientScenes({
    addFixtureBoxes() { fixtures++; return { dispose() { fixtures--; } }; },
    addBeachFixtures() { fixtures++; return { dispose() { fixtures--; } }; },
    addResident(id) {
      assert.equal(actors.has(id), false);
      actors.set(id, null);
      return { move(pose) { actors.set(id, pose); }, dispose() { actors.delete(id); } };
    },
  }, () => ready);
  const site = FIXED_AMBIENT_SITES.find(site => site.id === 'harbor-musician');
  const end = FIXED_AMBIENT_SITES.find(site => site.id === 'neighborhood-playground');
  runtime.update(site.anchor, site.bounds, 0);
  assert.equal(runtime.snapshot().id, null);
  ready = true;
  runtime.update(site.anchor, site.bounds, 1);
  assert.equal(runtime.snapshot().id, site.id);
  assert.equal(fixtures, 1);
  assert.equal(actors.size, 2);
  runtime.update(end.anchor, site.bounds, 2);
  assert.equal(runtime.snapshot().id, site.id, 'a visible previous site is not displaced by a nearer one');
  runtime.update(end.anchor, end.bounds, 3);
  assert.equal(runtime.snapshot().id, end.id);
  assert.equal(fixtures, 1);
  assert.equal(actors.size, 2);
  ready = false;
  runtime.update(end.anchor, end.bounds, 4);
  assert.equal(fixtures, 0);
  assert.equal(actors.size, 0);
  assert.deepEqual(runtime.snapshot(), { id: null, fixtures: 0, actors: [] });
  ready = true;
  runtime.update(site.anchor, site.bounds, 5);
  runtime.dispose();
  runtime.dispose();
  assert.equal(fixtures, 0);
  assert.equal(actors.size, 0);
});

test('F090 both beach pockets sit on sand and dry attendance has three supported visitors',()=>{
  const beaches=FIXED_AMBIENT_SITES.filter(site=>site.umbrellas);
  assert.deepEqual(beaches.map(s=>s.id),['south-beachgoers','east-beachgoers']);
  for (const beach of beaches) {
    assert.equal(beach.umbrellas.length,2);
    for(const {x,z,radius} of beach.umbrellas) for(let i=0;i<12;i++){
      const a=i/12*2*Math.PI;
      assert.equal(surfaceAt({x:x+radius*Math.cos(a),z:z+radius*Math.sin(a)}),'sand');
    }
    for (let i=0;i<180;i++) {
      const poses=beach.sample(i/12,{phase:'day',raining:false});
      assert.equal(poses.length,3);
      assert.equal(poses[0].pose.ambientPose,'picnic');
      assert.ok(poses.slice(1).every(actor=>actor.pose.motion==='walk'));
      assert.ok(poses.every(actor=>surfaceAt(actor.pose)==='sand'));
    }
    assert.equal(beach.sample(0,{phase:'dusk',raining:false}).length,2);
    assert.deepEqual(beach.sample(0,{phase:'night',raining:false}).map(p=>p.id),[beach.id+':shore-walker']);
    assert.deepEqual(beach.sample(0,{phase:'day',raining:true}).map(p=>p.id),[beach.id+':on-towel']);
    assert.equal(beach.sample(0,{phase:'night',raining:true}).length,0);
  }
});

test('F090 rain retires the dry-weather rigs without recreating beach art or exceeding the cast budget',()=>{
  const active=new Set();let art=0,loads=0,peak=0;
  const scene={
    addFixtureBoxes(){throw Error('Expected the beach batch');},
    addBeachFixtures(){art++;loads++;return {dispose(){art--;}};},
    addResident(id){
      assert(!active.has(id));
      active.add(id);peak=Math.max(peak,active.size);
      return {move(){},dispose(){assert(active.delete(id));}};
    },
  };
  const runtime=createFixedAmbientScenes(scene,()=>true), [first,second]=FIXED_AMBIENT_SITES.filter(s=>s.umbrellas);
  runtime.update(first.anchor,first.bounds,0,'day',0);
  assert.equal(runtime.snapshot().id,first.id);assert.equal(active.size,3);
  runtime.update(first.anchor,first.bounds,1,'day',.4);
  assert.deepEqual([...active],[first.id+':on-towel']);
  runtime.update(first.anchor,first.bounds,2,'day',.15);
  assert.equal(active.size,1,'rain holds through the hysteresis band');
  runtime.update(first.anchor,first.bounds,3,'night',.12);
  assert.equal(active.size,0);
  runtime.update(first.anchor,first.bounds,4,'night',.05);
  assert.deepEqual([...active],[first.id+':shore-walker']);
  runtime.update(first.anchor,first.bounds,5,'day',0);
  assert.equal(active.size,3);
  assert.equal(loads,1);assert.equal(art,1);
  runtime.update(second.anchor,second.bounds,6,'day',0);
  assert.equal(runtime.snapshot().id,second.id);
  assert.equal(active.size,3);assert.equal(peak,3);assert.equal(art,1);
  runtime.dispose();
  assert.equal(active.size,0);assert.equal(art,0);
});
