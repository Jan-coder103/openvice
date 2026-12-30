import type { Bounds, Point } from '../world/island.ts';
import { FIXED_AMBIENT_SITES } from '../world/ambient-scenes.ts';
import type { FixedAmbientActor, FixedAmbientSite } from '../world/ambient-scenes.ts';
import type { LightPhase } from '../rendering/day-night.ts';
import type { MainScene } from '../rendering/index.ts';

const ENTER = 33, KEEP = 42, MAX_VISIBLE_RETAIN = 54;

function overlaps(a: Bounds, b: Bounds) {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.z <= b.max.z && a.max.z >= b.min.z;
}

/** One scene at a time; don't replace a visible scene to service a nearer one. */
export function createFixedAmbientScenes(
  scene: Pick<MainScene, 'addFixtureBoxes' | 'addBeachFixtures' | 'addResident'>,
  ready: (site: FixedAmbientSite) => boolean,
) {
  let live: { site: FixedAmbientSite; actors: Map<string, ReturnType<MainScene['addResident']>>;
    art?: ReturnType<MainScene['addFixtureBoxes']> } | undefined;
  let raining = false;
  let playing: readonly FixedAmbientActor[] = [];
  const release = () => {
    const old = live;
    live = undefined;
    playing = [];
    if (!old) return;
    try { for (const actor of old.actors.values()) actor.dispose(); }
    finally { old.art?.dispose(); }
  };
  return {
    update(point: Point, view: Bounds, seconds: number, phase?: LightPhase, precipitation=0) {
      // Hysteresis avoids repeatedly allocating the same rigs at a rain threshold.
      raining = precipitation >= (raining ? .09 : .19);
      const distance2 = ({ anchor }: FixedAmbientSite) => (anchor.x - point.x) ** 2 + (anchor.z - point.z) ** 2;
      if (live) {
        const radius = overlaps(live.site.bounds, view) ? MAX_VISIBLE_RETAIN : KEEP;
        if (distance2(live.site) > radius ** 2 || !ready(live.site)) release();
      }
      if (!live) {
        let candidate: FixedAmbientSite | undefined, nearest = ENTER ** 2;
        for (const site of FIXED_AMBIENT_SITES) {
          const distance = distance2(site);
          if (distance > nearest || !ready(site)) continue;
          nearest = distance;
          candidate = site;
        }
        if (!candidate) return;
        live = { site: candidate, actors: new Map(),
          ...(candidate.umbrellas ? { art:scene.addBeachFixtures(candidate.boxes,candidate.umbrellas) }
            : candidate.boxes.length ? { art:scene.addFixtureBoxes(candidate.boxes) } : {}) };
      }
      playing = live.site.sample(seconds,{...(phase ? {phase} : {}),raining});
      for (const [id, actor] of live.actors) {
        if (playing.some(entry=>entry.id===id)) continue;
        actor.dispose();
        live.actors.delete(id);
      }
      for (const { id, role, pose } of playing) {
        let actor = live.actors.get(id);
        if (!actor) { actor = scene.addResident(id, role === 'vendor' ? 'retail' : role === 'officer' ? 'police' : undefined); live.actors.set(id, actor); }
        actor.move(pose);
      }
    },
    snapshot: () => ({ id: live?.site.id ?? null, fixtures: live ? live.site.boxes.length + (live.site.umbrellas?.length ?? 0) : 0, actors: playing }),
    dispose: release,
  };
}
