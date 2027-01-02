import { createRetailCast, sampleRetail } from './retail.ts';
import type { createRetailClock, RetailSite } from './retail.ts';
import { createTouchControls } from '../ui/touch-controls.ts';
import type { AssetRegistry } from '../assets/index.ts';
import { createFixedStepClock, PHYSICS_STEP_SECONDS, startFrameLoop } from '../core/index.ts';
import { createDebugOverlay } from '../debug/index.ts';
import type { createWallet } from './wallet.ts';
import { createKeyboardInput } from '../input/index.ts';
import { createPhysicsSimulation } from '../physics/index.ts';
import type { createPlayerHealth } from '../player/health.ts';
import { createWalkingController, PLAYER_HALF_EXTENTS } from '../player/index.ts';
import { createMainScene } from '../rendering/index.ts';
import { createHealthView } from '../ui/health.ts';
import { createWalletView } from '../ui/wallet.ts';
import { createWorldContext } from '../world/index.ts';
import { interiorDefinition, nearDoor } from '../world/interiors.ts';
import type { Interior } from '../world/interiors.ts';
import type { QualityTier } from '../quality/index.ts';

export type InteriorInteractable = Readonly<{
  point: Readonly<{ x: number; z: number }>;
  label: string;
  action(): string;
}>;

export async function createInteriorSession(options: {
  host: HTMLElement;
  room: Interior;
  retail?: { site: RetailSite; clock: ReturnType<typeof createRetailClock>; gap: number };
  interactables?: readonly InteriorInteractable[];
  assets: AssetRegistry;
  health: ReturnType<typeof createPlayerHealth> | null;
  wallet: ReturnType<typeof createWallet> | null;
  forceWebGL: boolean;
  quality: QualityTier;
  suspended(): boolean;
  paused(): boolean;
  touch: boolean;
  onExit(): void;
  onError(error: unknown): void;
  inspect?: (data: object) => void;
}) {
  const { host, room, wallet, health } = options;
  const spawn = { ...room.spawn, y: PLAYER_HALF_EXTENTS.y + .035 };
  const scene = await createMainScene(host, {
    onError: options.onError, forceWebGL: options.forceWebGL, neutralLighting: true,
    walkingCamera: { fov: 40, pitchDegrees: 73, distance: room.cameraDistance ?? 19 },
    player: { position: spawn, halfExtents: PLAYER_HALF_EXTENTS },
    vegetationAssets: options.assets, residents: Boolean(options.retail), originalMaterials: true, roomBoxes: room.boxes,
    ...(room.catalogBoxes ? { roomCatalogBoxes: room.catalogBoxes } : {}),
    staticScenery: Boolean(room.decorations?.length),
  });
  const cleanups: (() => void)[] = [];
  let release = async () => { await scene.dispose(); };
  try {
    const physics = createPhysicsSimulation(PHYSICS_STEP_SECONDS);
    const cast = options.retail ? createRetailCast(scene) : null;
    if (cast) cleanups.push(cast.dispose);
    const world = createWorldContext(interiorDefinition(room.id));
    const publish = () => {
      if (!options.inspect) return;
      const p = physics.getSnapshot();
      const pose = p.disposed ? null : player.getPose();
      options.inspect({ ...scene.getSnapshot(), physics: p, interior: room.id,
        ...(cast ? { retail: { id: room.id, actors: cast.snapshot(), rigs: scene.residentArt().rigs } } : {}),
        world: { ...world.getSnapshot(), playerTile: pose ? world.getTileAt(pose.position) : null },
        player: { pose }, health: health?.snapshot() ?? null, wallet: wallet?.snapshot() ?? null });
    };
    let disposed = false;
    release = async () => {
      if (disposed) return;
      disposed = true;
      try { for (const cleanup of cleanups.reverse()) cleanup(); }
      finally {
        try { physics.dispose(); } finally { world.dispose(); await scene.dispose(); }
      }
    };
    for (const box of room.boxes) {
      if (box.solid) physics.createCuboid({ kind: 'fixed', position: box.position, halfExtents: box.halfExtents });
    }
    if (room.decorations) cleanups.push(scene.addDecorations(room.decorations).dispose);
    const player = createWalkingController(physics, scene.getGroundDirections(), PHYSICS_STEP_SECONDS, spawn);
    cleanups.push(player.dispose);
    const input = createKeyboardInput(window, document, undefined, options.suspended);
    cleanups.push(input.dispose);
    const touch = options.touch ? createTouchControls(host, options.suspended) : null;
    if (touch) cleanups.push(touch.dispose);
    const resetInput = () => { input.reset(); touch?.reset(); };
    const label = document.createElement('p');
    label.className = 'interior-location';
    label.textContent = room.name;
    const hint = document.createElement('p');
    hint.id = 'vehicle-hint';
    hint.setAttribute('role', 'status');
    const hud = document.createElement('div');
    hud.className = 'interior-hud';
    host.append(label, hint, hud);
    cleanups.push(() => { label.remove(); hint.remove(); hud.remove(); });
    const healthView = health ? createHealthView(hud) : null;
    const walletView = wallet ? createWalletView(hud) : null;
    if (health && healthView) healthView.update(health.snapshot());
    if (wallet && walletView) walletView.update(wallet.snapshot());
    cleanups.push(() => { healthView?.dispose(); walletView?.dispose(); });
    const debug = createDebugOverlay(host, scene.setDebugVisibility);
    cleanups.push(debug.dispose);
    scene.setQualityTier(options.quality);
    let motion: 'idle' | 'walk' | 'run' = 'idle', yaw = Math.PI;
    let notice = '', noticeSteps = 0;
    const nearestInteractable = (at: { x: number; z: number }) =>
      (options.interactables ?? []).reduce<InteriorInteractable | undefined>((best, item) => {
        const distance = Math.hypot(at.x - item.point.x, at.z - item.point.z);
        return distance <= 1.7 && (!best || distance <
          Math.hypot(at.x - best.point.x, at.z - best.point.z)) ? item : best;
      }, undefined);
    let hasRendered = false;
    const clock = createFixedStepClock(() => {
      if (options.suspended()) return false;
      const before = player.getPose().position;
      const base = input.getSnapshot();
      const actions = touch?.movement(base) ?? base;
      player.step(actions);
      physics.step();
      if (options.retail) options.retail.clock.advanceVisit(options.retail.site, PHYSICS_STEP_SECONDS, options.retail.gap);
      wallet?.step(PHYSICS_STEP_SECONDS);
      const after = player.getPose().position;
      const dx = after.x - before.x, dz = after.z - before.z;
      motion = Math.hypot(dx, dz) > .005 ? actions.sprint ? 'run' : 'walk' : 'idle';
      if (motion !== 'idle') yaw = Math.atan2(dx, dz);
      const tap = touch?.takeCommand();
      if (input.takeInteract() || tap) {
        if (nearDoor(after, room.exit)) { resetInput(); options.onExit(); }
        else {
          const target = nearestInteractable(after);
          if (target) {
            notice = target.action();
            noticeSteps = 300;
            if (health && healthView) healthView.update(health.snapshot());
            if (wallet && walletView) walletView.update(wallet.snapshot());
          }
        }
      }
      return true;
    });
    const draw = (time: number, alpha: number) => {
      const pose = player.getPose(alpha);
      if (wallet && walletView) walletView.update(wallet.snapshot());
      const nearby = nearDoor(player.getPose().position, room.exit);
      const target = nearby ? undefined : nearestInteractable(player.getPose().position);
      if (noticeSteps > 0) noticeSteps--;
      touch?.update('walk', nearby ? 'Exit ' + room.name : target?.label ?? 'Interact');
      const message = noticeSteps > 0 ? notice
        : nearby && !touch ? 'E · Exit ' + room.name
        : target && !touch ? 'E · ' + target.label : '';
      if (!hasRendered || hint.textContent !== message) {
        hint.textContent = message;
        hint.hidden = !message;
      }
      hasRendered = true;
      const retail = options.retail;
      if (cast && retail) cast.update(sampleRetail(retail.site, retail.clock.seconds(room.id), 'interior', retail.clock.onBreak(room.id)));
      scene.renderFrame(pose, true, { motion, yaw, seconds: physics.getStepCount() * PHYSICS_STEP_SECONDS });
      if (debug.active()) debug.update(time, () => {
        const { backend, triangles, drawCalls } = scene.getSnapshot();
        return { backend, triangles, drawCalls, activeTiles: 0, pendingLoads: 0, actors: 1, physicsMs: 0, quality: 'Interior' };
      });
      publish();
    };
    draw(0, 1);
    const loop = startFrameLoop({ requestFrame: cb => requestAnimationFrame(cb),
      cancelFrame: id => cancelAnimationFrame(id), render: time => { if (options.paused()) clock.reset(); else draw(time, clock.advance(time).alpha); },
      onError: options.onError });
    cleanups.push(loop.stop);
    return { backend: scene.backend, resetInput, refreshHud(){if(health&&healthView)healthView.update(health.snapshot());if(wallet&&walletView)walletView.update(wallet.snapshot());}, setQuality: scene.setQualityTier, setWireframeView: scene.setWireframeView, async dispose() { await release(); publish(); } };
  } catch (error) {
    await release();
    throw error;
  }
}
