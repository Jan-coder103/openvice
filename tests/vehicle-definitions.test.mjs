import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATALOG_VEHICLE_IDS, VEHICLE_KIND_DEFINITIONS, vehicleDefinitionFor,
} from '../src/vehicles/definitions.ts';
import { WHEEL_PROFILES } from '../src/vehicles/wheel-physics.ts';

const manifest = JSON.parse(readFileSync(
  new URL('../public/models/manifest.json', import.meta.url), 'utf8'));
const catalogVehicles = manifest.models
  .filter(model => model.category.startsWith('vehicles/'));

test('F149 every catalog vehicle has exactly one definition', () => {
  assert.equal(catalogVehicles.length, 20);
  assert.deepEqual([...CATALOG_VEHICLE_IDS].sort(),
    catalogVehicles.map(model => model.id).sort());
  for (const model of catalogVehicles) {
    const definition = vehicleDefinitionFor(model.id);
    assert.ok(definition, model.id);
    assert.equal(definition.catalogId, model.id);
    assert.equal(definition.medium, model.category.split('/')[1], model.id);
  }
  // Only the taxi is original-only; no duplicate canonical ids.
  assert.deepEqual(VEHICLE_KIND_DEFINITIONS.filter(d => d.catalogId === null)
    .map(d => d.id), ['taxi']);
  assert.equal(new Set(VEHICLE_KIND_DEFINITIONS.map(d => d.id)).size,
    VEHICLE_KIND_DEFINITIONS.length);
});

test('F149 original ids and legacy aliases resolve to the catalog entry', () => {
  const pairs = {
    minivan: 'family-minivan-924de0', 'legacy:minivan': 'family-minivan-924de0',
    pickup: 'suburban-pickup-truck-d15ea2', 'legacy:pickup': 'suburban-pickup-truck-d15ea2',
    'delivery-van': 'boxy-delivery-van-a3ceae', ambulance: 'ambulance-van-29919a',
    'police-cruiser': 'police-cruiser-a2d25e', 'sport-bike': 'codex-sport-motorbike',
    'garbage-truck': 'garbage-truck-a7ffbf', 'city-bus': 'city-bus-49fd97',
    bicycle: 'city-bicycle-5b67d1', 'fishing-boat': 'small-fishing-boat-4ac0e3',
    'jet-ski': 'codex-jet-ski', helicopter: 'helicopter-9d1986',
    'light-plane': 'single-engine-light-aircraft-24478f',
  };
  for (const [id, catalogId] of Object.entries(pairs))
    assert.equal(vehicleDefinitionFor(id), vehicleDefinitionFor(catalogId), id);
  assert.equal(vehicleDefinitionFor('taxi').id, 'taxi');
  assert.equal(vehicleDefinitionFor('bench'), undefined);
});

test('F149 definitions carry the pinned original values and sane new ones', () => {
  // Original masses (main.ts vehicleMass) and profiles, unchanged.
  const pinned = { minivan: 1750, pickup: 1950, 'delivery-van': 2350,
    'sport-bike': 260, ambulance: 2650, 'police-cruiser': 1750,
    'fishing-boat': 1100, 'jet-ski': 320 };
  for (const [id, massKg] of Object.entries(pinned))
    assert.equal(vehicleDefinitionFor(id).massKg, massKg, id);
  for (const id of ['minivan', 'taxi', 'pickup', 'delivery-van', 'ambulance', 'sport-bike'])
    assert.equal(vehicleDefinitionFor(id).wheelProfile, WHEEL_PROFILES[id], id);
  for (const definition of VEHICLE_KIND_DEFINITIONS) {
    assert.ok(definition.massKg > 0, definition.id);
    assert.ok(definition.enterRadius > 0, definition.id);
    assert.equal(definition.damageable, true, definition.id);
    if (definition.medium === 'land') {
      assert.ok(definition.wheelProfile, definition.id);
      assert.ok(definition.tuning.wheelbase > 0, definition.id);
      assert.equal(definition.boating, null, definition.id);
    } else assert.equal(definition.wheelProfile, null, definition.id);
    if (definition.medium === 'water') assert.ok(definition.boating, definition.id);
    assert.equal(definition.twoWheel,
      ['motorcycle', 'bicycle'].includes(definition.kind), definition.id);
    if (definition.twoWheel) assert.equal(definition.tuning.track, 0, definition.id);
  }
  const bicycle = vehicleDefinitionFor('bicycle');
  assert.equal(bicycle.fuelTankLitres, 0);
  assert.equal(bicycle.engineId, null);
  for (const definition of VEHICLE_KIND_DEFINITIONS)
    if (definition.id !== 'bicycle') assert.ok(definition.fuelTankLitres > 0, definition.id);
});

test('F149 the plane is explicitly unavailable, everything else available', () => {
  const plane = vehicleDefinitionFor('single-engine-light-aircraft-24478f');
  assert.equal(plane.kind, 'plane');
  assert.equal(plane.available, false);
  assert.match(plane.unavailableReason, /#205/);
  for (const definition of VEHICLE_KIND_DEFINITIONS)
    if (definition !== plane) assert.equal(definition.available, true, definition.id);
});
