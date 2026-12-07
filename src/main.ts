import { initializeApplication, startFrameLoop, createSessionLifecycle, createFixedStepClock, PHYSICS_STEP_SECONDS } from './core/index';
import { loadAssetRegistry } from './assets/index';
import { initializePhysicsDependency, createPhysicsSimulation } from './physics/index';
import { checkRenderingDependency, smokeRenderingBackend, createMainScene } from './rendering/index';
import { createStartupView } from './ui/index';
import { createDebugOverlay } from './debug/index';
import { createProfilingView } from './profiling/index';
import { createKeyboardInput } from './input/index';
import { createWalkingController, PLAYER_HALF_EXTENTS } from './player/index';
import { createWorldDefinition, createWorldContext, createTileStreamer } from './world/index';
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
  // F011 subdivides the existing foundation; final island/streaming tuning remains open.
  const worldDefinition = createWorldDefinition({ id: 'main-exterior', revision: 2,
    seed: 'foundation-v1', tileSize: 10 });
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
      onError: failScene, obstacles, streamGround: true,
      player: { position: playerSpawn, halfExtents: PLAYER_HALF_EXTENTS },
    });
    const world = createWorldContext(worldDefinition);
    let physics: ReturnType<typeof createPhysicsSimulation>;
    try { physics = createPhysicsSimulation(PHYSICS_STEP_SECONDS); }
    catch (error: unknown) { world.dispose(); await scene.dispose(); throw error; }
    let marker: ReturnType<typeof physics.createCuboid>;
    let player: ReturnType<typeof createWalkingController>;
    try {
      marker = physics.createCuboid({ kind: 'dynamic', position: { x: 0, y: 8, z: 0 },
        halfExtents: { x: 1.5, y: 1.5, z: 1.5 } });
      for (const box of obstacles) physics.createCuboid({ kind: 'fixed', ...box });
      player = createWalkingController(physics, scene.getGroundDirections(), PHYSICS_STEP_SECONDS, playerSpawn);
    } catch (error: unknown) { physics.dispose(); world.dispose(); await scene.dispose(); throw error; }
    const catalogue = Array.from({ length: 64 }, (_, i) => world.getTile({ x: i % 8 - 4, z: Math.floor(i / 8) - 4 }));
    const streaming = createTileStreamer(world, { maxResident: 64, maxConcurrentLoads: 4, workPerUpdate: 4,
      onError: failScene,
      load: tile => ({
        activate() {
          const box = { position: { x: (tile.bounds.min.x + tile.bounds.max.x) / 2, y: -0.5,
            z: (tile.bounds.min.z + tile.bounds.max.z) / 2 }, halfExtents: { x: 5, y: 0.5, z: 5 } };
          const body = physics.createCuboid({ kind: 'fixed', ...box });
          let visual: ReturnType<typeof scene.addGroundTile>;
          try { visual = scene.addGroundTile(box); }
          catch (error: unknown) { physics.removeBody(body); throw error; }
          let removed = false;
          return { dispose() {
            if (removed) return;
            removed = true;
            try { physics.removeBody(body); } finally { visual.dispose(); }
          } };
        },
        dispose() { /* Primitive preparation owns no resources before activation. */ },
      }),
    });
    type Bounds = { min: { x: number; z: number }; max: { x: number; z: number } };
    const around = (position: { x: number; z: number }, radius: number): Bounds => ({
      min: { x: position.x - radius, z: position.z - radius }, max: { x: position.x + radius, z: position.z + radius } });
    const intersects = (a: Bounds, b: Bounds): boolean => a.min.x <= b.max.x && a.max.x >= b.min.x
      && a.min.z <= b.max.z && a.max.z >= b.min.z;
    const criticalTiles = (radius: number) => {
      const walking = around(player.getPose().position, radius);
      // The marker can rotate: cover its 2.6 m half-diagonal plus motion/contact margin.
      const falling = around(physics.getPose(marker).position, 5);
      return catalogue.filter(tile => intersects(tile.bounds, walking) || intersects(tile.bounds, falling));
    };
    const relevance = () => {
      const viewBounds = scene.getGroundViewBounds();
      const expand = (padding: number): Bounds => ({ min: { x: viewBounds.min.x - padding, z: viewBounds.min.z - padding },
        max: { x: viewBounds.max.x + padding, z: viewBounds.max.z + padding } });
      // 1.1 m covers capsule radius + eight 4 m/s catch-up steps + contact margin.
      const protectedTiles = criticalTiles(1.1);
      const ids = new Set(protectedTiles.map(tile => tile.id));
      return { protected: protectedTiles,
        wanted: catalogue.filter(tile => ids.has(tile.id) || intersects(tile.bounds, expand(2))),
        retained: catalogue.filter(tile => ids.has(tile.id) || intersects(tile.bounds, expand(4))) };
    };
    try {
      // Startup completes visible/essential terrain before enabling simulation or keyboard input.
      let initial = relevance();
      while (!streaming.isReady(initial.wanted)) {
        streaming.update(initial);
        await streaming.waitForLoads();
        initial = relevance();
      }
    } catch (error: unknown) {
      try { await streaming.dispose(); } finally {
        player.dispose(); physics.dispose(); world.dispose(); await scene.dispose();
      }
      throw error;
    }
    const input = createKeyboardInput(window, document);
    const debug = createDebugOverlay(host, scene.setDebugVisibility);
    let playerTile = world.getTileAt(playerSpawn);
    let waitingForCollision = false;
    const clock = createFixedStepClock(() => {
      waitingForCollision = !streaming.isReady(criticalTiles(0.5));
      if (waitingForCollision) return false;
      player.step(profiler?.getMovement() ?? input.getSnapshot());
      physics.step();
      playerTile = world.getTileAt(player.getPose().position);
      return true;
    });
    let timing = { steps: 0, alpha: 0, backlogSeconds: 0 };
    const profileMode = query.get('profile');
    const profiler = profileMode === '1' || profileMode === 'benchmark'
      ? createProfilingView({ host, mode: profileMode, requestedBackend: query.get('backend') === 'webgl2' ? 'webgl2' : 'auto',
        getMeasurements: () => {
          const s = scene.getSnapshot();
          return { backend: s.backend, width: s.width, height: s.height, pixelRatio: s.pixelRatio,
            steps: timing.steps, backlogSeconds: timing.backlogSeconds };
        },
      }) : null;
    const smokeMode = query.get('smoke');
    if (query.get('inspect') === '1' || smokeMode === 'auto' || smokeMode === 'webgl2') {
      profiler?.cancelBenchmark('Disable inspection and backend smoke to benchmark.');
    }
    const publish = (): void => {
      if (query.get('inspect') === '1') view.showSceneDiagnostics(JSON.stringify({ ...scene.getSnapshot(), physics: physics.getSnapshot(),
        streaming: { ...streaming.getSnapshot(), waitingForCollision },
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
        const debugActive = debug.active();
        if (debugActive) profiler?.cancelBenchmark('Close diagnostics and reload to benchmark without the overlay.');
        profiler?.startFrame();
        let physicsMs = 0;
        if (profiler?.isRecording()) {
          profiler.measure('streaming', () => streaming.update(relevance()));
          const sampled = debugActive ? performance.now() : undefined;
          timing = profiler.measure('simulation', () => clock.advance(time));
          if (sampled !== undefined) physicsMs = performance.now() - sampled;
          profiler.measure('render', () => scene.renderFrame(physics.getPose(marker, timing.alpha), player.getPose(timing.alpha)));
        } else {
          streaming.update(relevance());
          const sampled = debugActive ? performance.now() : undefined;
          timing = clock.advance(time);
          if (sampled !== undefined) physicsMs = performance.now() - sampled;
          scene.renderFrame(physics.getPose(marker, timing.alpha), player.getPose(timing.alpha));
        }
        profiler?.endFrame();
        if (debugActive) debug.update(time, () => {
          const rendering = scene.getSnapshot();
          const tiles = streaming.getSnapshot();
          return { backend: rendering.backend, triangles: rendering.triangles, drawCalls: rendering.drawCalls,
            activeTiles: tiles.active, pendingLoads: tiles.pendingLoads, actors: physics.getSnapshot().characters + 1,
            physicsMs };
        });
        publish();
      },
      onError: failScene,
    });
    return {
      backend: scene.backend,
      async dispose() {
        loop.stop();
        profiler?.dispose();
        debug.dispose();
        input.dispose();
        try { try { await streaming.dispose(); } finally { try { player.dispose(); } finally { physics.dispose(); } } }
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
