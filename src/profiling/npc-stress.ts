import type { ResidentPose, ResidentVisual } from '../pedestrians/index.ts';
import { createActorStressBenchmark, ACTOR_STRESS_ORDER } from './actor-stress.ts';
import type { PerformanceTrace } from './trace.ts';
import { RESIDENT_TRIANGLES, type NpcDetail } from '../rendering/resident-detail.ts';

export const NPC_STRESS_MODE = 'npc-stress';
export const NPC_STRESS_ORDER = ACTOR_STRESS_ORDER;
export const NPC_STRESS_CENTER = { x: 1184, z: -154 } as const;

export function npcStressPose(index: number, seconds: number): ResidentPose {
  // Coprime stride distributes the smaller crowds over the same plaza area.
  const slot = index * 17 % 50;
  const row = Math.floor(slot / 10), column = slot % 10;
  const phase = 2 * seconds + row * .72;
  return { x: NPC_STRESS_CENTER.x + (column - 4.5) * 1.34 + .65 * Math.sin(phase),
    z: NPC_STRESS_CENTER.z + (row - 2) * 1.7, yaw: Math.cos(phase) >= 0 ? Math.PI / 2 : -Math.PI / 2,
    motion: 'walk', seconds: seconds + index * .31 };
}


export function createNpcStressBenchmark(host: HTMLElement, trace: PerformanceTrace, canvas: HTMLCanvasElement,
  readView: () => { width: number; height: number; dpr: number },
  add: (id: string) => ResidentVisual, art: () => { state: string; rigs: number; fallbacks: number; near: number; far: number },
  worldReady: () => boolean, cameraDistance: number, detail: NpcDetail) {
  return createActorStressBenchmark(host, trace, canvas, readView, worldReady, {
    title: 'NPC stress test', key: 'npcs', noun: 'NPCs', scene: 'downtown-civic-square', slug: 'npc-stress',
    residentDetail: { level:detail, trianglesPerActor:RESIDENT_TRIANGLES[detail] },
    instructions: `Civic Square · 10 → 20 → 50 → 10 walking NPCs · ${detail==='near' ? 'Level 2 (near)' : 'Level 3 (far)'}.`,
    camera: { target: NPC_STRESS_CENTER, distance: cameraDistance },
    workloadNote: 'Pins one gameplay detail level at the same camera and uses independent animation mixers, the real exterior renderer and deterministic motion. No resident AI, NPC collision, traffic or normal save.',
    prepare(count) {
      const actors: ResidentVisual[] = [];
      for (let i = 0; i < count; i++) {
        const actor = add(`npc-stress:${i}`);
        actors.push(actor);
        actor.move(npcStressPose(i, 0));
      }
      return {
        readiness() {
          const state = art();
          if (state.state === 'unavailable') return 'unavailable';
          return state[detail] === count && state.rigs === count && state.fallbacks === 0 ? 'ready' : 'pending';
        },
        render(seconds) { actors.forEach((actor, i) => actor.move(npcStressPose(i, seconds))); },
        dispose() { for (const actor of actors) actor.dispose(); },
      };
    },
  });
}
