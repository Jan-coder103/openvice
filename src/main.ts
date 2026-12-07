import { initializeApplication, startFrameLoop, createSessionLifecycle, createFixedStepClock, PHYSICS_STEP_SECONDS } from './core/index';
import { loadAssetRegistry } from './assets/index';
import { initializePhysicsDependency, createPhysicsSimulation } from './physics/index';
import { checkRenderingDependency, smokeRenderingBackend, createMainScene } from './rendering/index';
import { createStartupView } from './ui/index';
import { createKeyboardInput } from './input/index';
import { createWalkingController, PLAYER_HALF_EXTENTS } from './player/index';
import { createWorldDefinition, createWorldContext } from './world/index';
import './style.css';

// R032: composition root wires ports; engine implementation stays in its adapter.
async function start(): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status');
  const host = document.querySelector<HTMLElement>('#world-view');
  if (!status || !host) throw new Error('Missing application mount.');
  const view = createStartupView(status);
  const query = new URLSearchParams(location.search);
  let hidden = false;
  let destroyed = false;
  let ready = false;
  let transition = 0;
  // F010 identity scaffolding reuses the existing foundation scale, not a streaming budget.
  const worldDefinition = createWorldDefinition({ id: 'main-exterior', revision: 1,
    seed: 'foundation-v1', tileSize: 80 });
  const playerSpawn = { x: -4, y: 0.92, z: 5 };
  const obstacles = [
    { position: { x: -4, y: 1.5, z: 0 }, halfExtents: { x: 2, y: 1.5, z: 0.5 } },
    { position: { x: -12, y: 1.5, z: 0 }, halfExtents: { x: 0.5, y: 1.5, z: 12.5 } },
    { position: { x: 12, y: 1.5, z: 0 }, halfExtents: { x: 0.5, y: 1.5, z: 12.5 } },
    { position: { x: 0, y: 1.5, z: -12 }, halfExtents: { x: 11.5, y: 1.5, z: 0.5 } },
    { position: { x: 0, y: 1.5, z: 12 }, halfExtents: { x: 11.5, y: 1.5, z: 0.5 } },
  ];
  const lifecycle = createSessionLifecycle(async () => {
    const scene = await createMainScene(host, {
      forceWebGL: query.get('backend') === 'webgl2',
      onError: failScene, obstacles,
      player: { position: playerSpawn, halfExtents: PLAYER_HALF_EXTENTS },
    });
    const world = createWorldContext(worldDefinition);
    let physics: ReturnType<typeof createPhysicsSimulation>;
    try { physics = createPhysicsSimulation(PHYSICS_STEP_SECONDS); }
    catch (error: unknown) { world.dispose(); await scene.dispose(); throw error; }
    let marker: ReturnType<typeof physics.createCuboid>;
    let player: ReturnType<typeof createWalkingController>;
    try {
      physics.createCuboid({ kind: 'fixed', position: { x: 0, y: -0.5, z: 0 },
        halfExtents: { x: 40, y: 0.5, z: 40 } });
      marker = physics.createCuboid({ kind: 'dynamic', position: { x: 0, y: 8, z: 0 },
        halfExtents: { x: 1.5, y: 1.5, z: 1.5 } });
      for (const box of obstacles) physics.createCuboid({ kind: 'fixed', ...box });
      player = createWalkingController(physics, scene.getGroundDirections(), PHYSICS_STEP_SECONDS, playerSpawn);
    } catch (error: unknown) { physics.dispose(); world.dispose(); await scene.dispose(); throw error; }
    const input = createKeyboardInput(window, document);
    let playerTile = world.getTileAt(playerSpawn);
    const clock = createFixedStepClock(() => {
      player.step(input.getSnapshot());
      physics.step();
      playerTile = world.getTileAt(player.getPose().position);
    });
    let timing = { steps: 0, alpha: 0, backlogSeconds: 0 };
    const publish = (): void => {
      if (query.get('inspect') === '1') view.showSceneDiagnostics(JSON.stringify({ ...scene.getSnapshot(), physics: physics.getSnapshot(),
        world: { ...world.getSnapshot(), playerTile: world.getSnapshot().disposed ? null : playerTile },
        player: { ...player.getSnapshot(), pose: player.getSnapshot().disposed ? null : player.getPose(),
          renderedPose: player.getSnapshot().disposed ? null : player.getPose(timing.alpha) },
        groundDirections: scene.getGroundDirections(), timing, input: input.getSnapshot(), marker: physics.getSnapshot().disposed ? null : physics.getPose(marker),
        renderedMarker: physics.getSnapshot().disposed ? null : physics.getPose(marker, timing.alpha) }));
    };
    const loop = startFrameLoop({
      requestFrame: callback => requestAnimationFrame(callback),
      cancelFrame: id => cancelAnimationFrame(id),
      render: time => {
        timing = clock.advance(time);
        scene.renderFrame(physics.getPose(marker, timing.alpha), player.getPose(timing.alpha));
        publish();
      },
      onError: failScene,
    });
    return {
      backend: scene.backend,
      async dispose() {
        loop.stop();
        input.dispose();
        try { try { player.dispose(); } finally { physics.dispose(); } }
        finally { world.dispose(); try { await scene.dispose(); } finally { publish(); } }
      },
    };
  });
  async function startScene(): Promise<void> {
    if (!ready || hidden || destroyed) return;
    const token = ++transition;
    view.showSceneState('starting');
    try {
      const session = await lifecycle.start();
      if (session && token === transition && !hidden && !destroyed) {
        view.showSceneState('running', session.backend);
      }
    } catch (error: unknown) {
      if (token === transition && !destroyed) {
        view.showSceneState('failed');
        console.error('Openvice scene failed:', error);
      }
    }
  }
  async function stopScene(): Promise<void> {
    const token = ++transition;
    try {
      await lifecycle.stop();
      if (token === transition && !destroyed) view.showSceneState('stopped');
    } catch (error: unknown) {
      if (!destroyed) view.showSceneState('failed');
      console.error('Openvice scene cleanup failed:', error);
    }
  }
  function failScene(error: unknown): void {
    const token = transition;
    console.error('Openvice rendering failed:', error);
    void stopScene().then(() => {
      if (transition === token + 1 && !destroyed) view.showSceneState('failed');
    });
  }
  const unbind = view.bindSceneControls(() => { void startScene(); }, () => { void stopScene(); });
  const pageHide = (): void => { hidden = true; void stopScene(); };
  const pageShow = (): void => { hidden = false; void startScene(); };
  window.addEventListener('pagehide', pageHide);
  window.addEventListener('pageshow', pageShow);
  import.meta.hot?.dispose(() => {
    destroyed = true;
    unbind();
    window.removeEventListener('pagehide', pageHide);
    window.removeEventListener('pageshow', pageShow);
    void lifecycle.dispose().catch(error => console.error('Openvice teardown failed:', error));
  });
  try {
    const assets = await loadAssetRegistry();
    const versions = await initializeApplication({
      checkRendering: checkRenderingDependency,
      initializePhysics: initializePhysicsDependency,
    });
    if (destroyed) return;
    ready = true;
    view.showReady(versions);
    view.showAssetRegistryReady(assets.models.length);
    await startScene();
    const smoke = query.get('smoke');
    if (!hidden && !destroyed && (smoke === 'auto' || smoke === 'webgl2')) {
      try {
        const result = await smokeRenderingBackend(smoke === 'webgl2');
        view.showBackendSmokeResult(JSON.stringify(result), true);
      } catch (error: unknown) {
        view.showBackendSmokeResult(error instanceof Error ? error.message : String(error), false);
      }
    }
  } catch (error: unknown) {
    if (!destroyed) { view.showFailure(); view.showSceneState('failed'); }
    console.error('Openvice startup failed:', error);
  }
}

void start();
