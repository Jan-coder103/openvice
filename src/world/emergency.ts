import type { EmergencyCall } from '../gameplay/emergency.ts';
import { DISTRICT_BUILDINGS } from './island.ts';
import { HOSPITAL } from './hospital.ts';

function frontage(id: string) {
  const plot = DISTRICT_BUILDINGS.find(plot => plot.id === id);
  const a = plot?.approach[0], b = plot?.approach[1];
  if (!a || !b) throw new Error('Missing emergency frontage: ' + id);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

const bay = { x: HOSPITAL.ambulance.x, z: HOSPITAL.ambulance.z, name: 'Town Hospital bay' };

function call(id: string, patient: string, plot: string, place: string): EmergencyCall {
  return { id, patient, pickup: { ...frontage(plot), name: place }, hospital: bay };
}

/**
 * F118 callouts: injured residents wait on real concrete frontages
 * (same authored spots F087 delivers to, plus the supermarket and a
 * rural house for the long runs). Dispatch order is by round-trip
 * distance in the gameplay module, so chains escalate outward.
 */
export const EMERGENCY_CALLS: readonly EmergencyCall[] = [
  call('south-house-fall', 'Resident with a fall', 'south-front-9', 'South house'),
  call('ocean-house-sprain', 'Jogger with a sprained ankle', 'ocean-front-7', 'Ocean house'),
  call('supermarket-faint', 'Shopper who fainted', 'supermarket', 'Supermarket'),
  call('cafe-burn', 'Barista with a scalded hand', 'north-front-5', 'Palm Cup Café'),
  call('harbor-cut', 'Dock worker with a cut hand', 'harbor-east-7', 'Harbor shop'),
  call('marina-dizzy', 'Sailor feeling dizzy', 'marina', 'Marina office'),
  call('north-house-fever', 'Resident with a high fever', 'north-back-10', 'North house'),
  call('rural-house-bite', 'Farmer with a snake bite', 'east-rural-house-1', 'Rural house'),
];

export const AMBULANCE_ID = 'hospital:ambulance';
export const AMBULANCE_HOME = {
  id: AMBULANCE_ID,
  pose: { position: [HOSPITAL.ambulance.x, .027, HOSPITAL.ambulance.z] as const, yaw: HOSPITAL.ambulance.yaw },
  scale: .84,
} as const;
