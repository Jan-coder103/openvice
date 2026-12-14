import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIslandMesh, isInsideBuildingSolid, isVegetationFootprintClear, surfaceAt }
  from '../src/world/island.ts';
import { AIRPORT, AIRPORT_EDGE_LIGHTS, AIRPORT_MARKINGS, insideAirportSolid, intersectsAirport }
  from '../src/world/airport.ts';
import { PLANE_RUNWAY, intersectsRunway, runwayAt, runwayCoordinates, runwayPosition }
  from '../src/world/runway.ts';
import { airportLightState, createAirportLights } from '../src/rendering/airport-lights.ts';
import { sampleDayNight } from '../src/rendering/day-night.ts';
import { Group } from 'three/webgpu';

test('F086 airport sits clear of the strip, houses and shore road', () => {
  // Apron and taxiway are paved; the gate opens onto the existing road.
  assert.equal(surfaceAt(runwayPosition(33, -20)), 'concrete');
  assert.equal(surfaceAt(runwayPosition(31, -10)), 'concrete');
  assert.equal(surfaceAt(AIRPORT.entry), 'asphalt');
  assert.equal(surfaceAt(AIRPORT.heliPad), 'concrete');
  // No solid intrudes on the usable strip; the windsock stays beside it.
  for (const { local: [u1, u2, v1, v2] } of AIRPORT.solids)
    assert.ok(v2 < -PLANE_RUNWAY.halfWidth || u2 < -40, `solid ${u1},${v1} clear of runway`);
  assert.equal(runwayAt(PLANE_RUNWAY.spawn.x, PLANE_RUNWAY.spawn.z), PLANE_RUNWAY.elevation);
  assert.equal(insideAirportSolid(PLANE_RUNWAY.spawn, .5), false);
  // Gate and taxiway gaps stay open, buildings and fence stay solid.
  assert.equal(insideAirportSolid(runwayPosition(46, -31), .25), false);
  assert.equal(insideAirportSolid(runwayPosition(31, -10.5), .25), false);
  assert.equal(isInsideBuildingSolid(AIRPORT.tower, .25), true);
  assert.equal(insideAirportSolid(runwayPosition(22, -24), .25), true);
  assert.equal(insideAirportSolid(runwayPosition(20, -10.5), .1), true);
  // Planting keeps off the apron; the parked plane fits its parking box.
  assert.equal(isVegetationFootprintClear({ min: { x: 10, z: -85 }, max: { x: 14, z: -81 } }), false);
  const parked = runwayCoordinates(AIRPORT.parkedPlane.x, AIRPORT.parkedPlane.z);
  assert.ok(Math.abs(parked.along - 20) < .01 && Math.abs(parked.across + 15.5) < .01);
  assert.equal(intersectsAirport({ min: { x: 0, z: -90 }, max: { x: 10, z: -80 } }), true);
  assert.equal(intersectsAirport({ min: { x: 200, z: 0 }, max: { x: 210, z: 10 } }), false);
  assert.equal(intersectsRunway(AIRPORT.bounds), true, 'bounds span the strip for tile leases');
});

test('F086 structures stream with their tiles and markings stay on the field', () => {
  const t = AIRPORT.tower;
  const tile = { min: { x: Math.floor(t.x / 20) * 20, z: Math.floor(t.z / 20) * 20 },
    max: { x: Math.floor(t.x / 20) * 20 + 20, z: Math.floor(t.z / 20) * 20 + 20 } };
  const own = buildIslandMesh(tile);
  const far = buildIslandMesh({ min: { x: 200, z: 0 }, max: { x: 220, z: 20 } });
  assert.equal(own.airport, true);
  assert.equal(far.airport, undefined);
  const heights = own.collider.vertices.filter((n, i) => i % 3 === 1);
  assert.ok(Math.max(...heights) > 9, 'tower collider reaches the cab');
  assert.deepEqual(buildIslandMesh(tile).collider, own.collider, 'tile rebuild is deterministic');
  for (const mark of AIRPORT_MARKINGS) {
    const { along, across } = runwayCoordinates(mark.x, mark.z);
    assert.ok(Math.abs(along) <= 62 && Math.abs(across) <= 29, `marking ${along},${across} on field`);
  }
  assert.ok(AIRPORT_MARKINGS.length > 40, 'numbers, bars, taxiway and parking paint exist');
  assert.equal(AIRPORT_EDGE_LIGHTS.length, 30);
});

test('F086 night lighting follows F078 and adds no dynamic light', () => {
  const day = airportLightState(0, sampleDayNight(140).nightFactor, 'high', AIRPORT.tower);
  const night = airportLightState(.25, sampleDayNight(380).nightFactor, 'high', AIRPORT.tower);
  const fade = airportLightState(0, sampleDayNight(359).nightFactor, 'high', AIRPORT.tower);
  assert.equal(day.visible, false);
  assert.equal(night.opacity, 1);
  assert.ok(fade.opacity > 0 && fade.opacity < 1);
  assert.ok(night.beacon > airportLightState(.75, 1, 'high', AIRPORT.tower).beacon,
    'beacon pulses');
  assert.equal(airportLightState(0, 1, 'low', AIRPORT.tower).glow, false);
  assert.equal(airportLightState(0, 1, 'high', { x: 400, z: 0 }).visible, false);
  const group = new Group();
  const layer = createAirportLights(group);
  layer.update(.25, 1, 'balanced', AIRPORT.tower);
  group.traverse(object => assert.notEqual(object.isLight, true));
  assert.equal(layer.snapshot().visible, true);
  layer.dispose();
  assert.equal(group.children.length, 0);
});
