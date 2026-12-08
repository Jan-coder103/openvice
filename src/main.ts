import { initializeApplication, startFrameLoop, createSessionLifecycle, createFixedStepClock, PHYSICS_STEP_SECONDS } from './core/index';
import type { PhysicsPose, StaticTriangleMesh } from './core/index';
import { loadAssetRegistry } from './assets/index';
import type { AssetRegistry } from './assets/index';
import { initializePhysicsDependency, createPhysicsSimulation } from './physics/index';
import { checkRenderingDependency, smokeRenderingBackend, createMainScene } from './rendering/index';
import { buildMinimapImage, createMinimap, createStartupView } from './ui/index';
import { createDebugOverlay } from './debug/index';
import { createProfilingView } from './profiling/index';
import { createKeyboardInput } from './input/index';
import { createWalkingController, PLAYER_HALF_EXTENTS } from './player/index';
import { createWorldDefinition, createWorldContext, createTileStreamer } from './world/index';
import { BRIDGES, DOCK_SPAWN, buildIslandMesh, DISTRICT_BUILDINGS, getIslandMapLayers, HARBOR, ISLAND_BOUNDS, ISLAND_SPAWN, ISLAND_TILE_SIZE, sampleIsland, surfaceAt } from './world/island';
import type { Bounds } from './world/island';
import { createVegetationPlanner } from './world/vegetation';
import { createParkingPlan } from './world/parking';
import type { ParkingSite } from './world/parking';
import { createVehicleInstance } from './vehicles/index';
import { VEHICLE_DRIVER, VEHICLE_ENTRY_RADIUS, vehicleExitCandidates } from './vehicles/interaction';
import { createSceneryPlan } from './world/scenery';
import { createAmbientSelector, createAmbientSites } from './world/ambient';
import { createQualityController, parseQualityMode, QUALITY_SETTINGS } from './quality/index';
import { createQualityView, qualityLabel } from './ui/quality';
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
  const worldDefinition = createWorldDefinition({ id: 'main-exterior', revision: 5,
    seed: 'island-v1', tileSize: ISLAND_TILE_SIZE });
  const inspectionStart = query.get('inspect') === '1' ? query.get('start') : null;
  const inspectionBridge = BRIDGES.find(bridge => bridge.id === inspectionStart);
  const inspectionBuilding = DISTRICT_BUILDINGS.find(plot => plot.id === inspectionStart);
  const includeScenery = query.get('overview') !== '1'
    && !(query.get('inspect') === '1' && query.get('scenery') === 'original');
  const parking = includeScenery ? createParkingPlan(worldDefinition.seed) : null;
  const parkingPreview = parking?.sites.find(site => site.id === 'parked:6');
  let playerSpawn: { x: number; y: number; z: number } = ISLAND_SPAWN;
  if (inspectionBridge) {
    playerSpawn = { x: inspectionBridge.from.x + (inspectionBridge.id === 'west' ? 8 : -8),
      y: ISLAND_SPAWN.y, z: inspectionBridge.from.z };
  } else if (inspectionStart === 'harbor') {
    playerSpawn = HARBOR.inspectionSpawn;
  } else if (inspectionStart === 'dock') {
    playerSpawn = DOCK_SPAWN;
  } else if (inspectionStart === 'quay') {
    const x = HARBOR.innerEast;
    playerSpawn = { x, y: ISLAND_SPAWN.y, z: sampleIsland(x).bay + 2.4 };
  } else if (inspectionStart === 'crossing') {
    const x = 218;
    playerSpawn = { x, y: ISLAND_SPAWN.y, z: sampleIsland(x).spine - 16 };
  } else if (inspectionStart === 'parking' && parkingPreview) {
    playerSpawn = { ...parkingPreview.approach, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'beach') {
    const x = 285;
    playerSpawn = { x, y: ISLAND_SPAWN.y, z: sampleIsland(x).ocean - 8 };
  } else if (inspectionBuilding) {
    const [left, right] = inspectionBuilding.approach;
    if (left && right) playerSpawn = { x: (left.x + right.x) / 2, y: ISLAND_SPAWN.y, z: (left.z + right.z) / 2 };
  }
  const overview = query.get('overview') === '1' ? buildIslandMesh(ISLAND_BOUNDS, 'overview') : undefined;
  let minimapImage: string | undefined;
  let assets: AssetRegistry;
  const vegetationFor = overview ? null : createVegetationPlanner(worldDefinition.seed);
  const scenery = includeScenery ? createSceneryPlan(worldDefinition.seed) : null;
  const ambientSites = scenery && vegetationFor
    ? createAmbientSites(worldDefinition.seed, [...scenery.placements, ...(parking?.sites ?? [])], vegetationFor) : [];
  const profileMode = overview ? null : query.get('profile');
  const requestedQuality = parseQualityMode(query.get('quality'));
  let qualityMode = overview ? 'high'
    : requestedQuality ?? (query.get('inspect') === '1' || profileMode === 'benchmark' || profileMode === '1'
      ? 'high' : 'auto');
  // Benchmarks use a fixed preset; quality changes invalidate them.
  if (profileMode === 'benchmark' && qualityMode === 'auto') qualityMode = 'high';
  const lifecycle = createSessionLifecycle(async () => {
    const scene = await createMainScene(host, {
      forceWebGL: query.get('backend') === 'webgl2',
      neutralLighting: query.get('inspect') === '1' && query.get('lighting') === 'neutral',
      onError: failScene, ...(overview ? { overview } : { vegetationAssets: assets, staticScenery: scenery !== null }),
      player: { position: playerSpawn, halfExtents: PLAYER_HALF_EXTENTS },
    });
    const world = createWorldContext(worldDefinition);
    const parked = new Map<string, ReturnType<typeof createVehicleInstance>>();
    const residentParking = new Map<string, ParkingSite>();
    const parkedHullShapes = new Map<string, StaticTriangleMesh>();
    const parkedHulls = new Map<string, ReturnType<typeof physics.createStaticTriangleMesh>>();
    let mounted: { site: ParkingSite; vehicle: ReturnType<typeof createVehicleInstance>; pose: PhysicsPose } | null = null;
    let physics: ReturnType<typeof createPhysicsSimulation>;
    try { physics = createPhysicsSimulation(PHYSICS_STEP_SECONDS); }
    catch (error: unknown) { world.dispose(); await scene.dispose(); throw error; }
    let marker: ReturnType<typeof physics.createCuboid>;
    let player: ReturnType<typeof createWalkingController>;
    try {
      marker = physics.createCuboid({ kind: 'dynamic', position: { x: 0, y: 8, z: -35 },
        halfExtents: { x: 1.5, y: 1.5, z: 1.5 } });
      player = createWalkingController(physics, scene.getGroundDirections(), PHYSICS_STEP_SECONDS, playerSpawn);
    } catch (error: unknown) { physics.dispose(); world.dispose(); await scene.dispose(); throw error; }

    const getPlayerPose = (alpha?: number) => mounted?.pose ?? player.getPose(alpha);
    const removeParkedHull = (id: string): void => {
      const body = parkedHulls.get(id);
      if (!body) return;
      physics.removeBody(body);
      parkedHulls.delete(id);
    };
    const restoreParkedHull = (id: string): void => {
      const shape = parkedHullShapes.get(id);
      if (shape && !parkedHulls.has(id)) parkedHulls.set(id, physics.createStaticTriangleMesh(shape));
    };
    // Generate stable identities near the view/actors, never scan the whole island per frame.
    const tilesIn = (bounds: Bounds) => {
      const min = world.getTileAt(bounds.min).coordinates, max = world.getTileAt(bounds.max).coordinates;
      const result: ReturnType<typeof world.getTile>[] = [];
      for (let z = min.z; z <= max.z; z++) for (let x = min.x; x <= max.x; x++) {
        result.push(world.getTile({ x, z }));
      }
      return result;
    };
    const combined = (...sets: ReturnType<typeof tilesIn>[]) =>
      [...new Map(sets.flat().map(tile => [tile.id, tile])).values()];
    const streaming = createTileStreamer(world, { maxResident: 64, maxConcurrentLoads: 4, workPerUpdate: 4,
      onError: failScene,
      load: tile => {
        const carSites = parking?.inTile(tile.bounds) ?? [];
        const data = buildIslandMesh(tile.bounds, 'tile', scenery?.changes, carSites, true);
        return {
          activate() {
            const body = data.collider ? physics.createStaticTriangleMesh(data.collider) : null;
            let visual: ReturnType<typeof scene.addIslandTile>;
            try {
              for (const { id, shape } of data.parkedColliders ?? []) {
                parkedHullShapes.set(id, shape);
                restoreParkedHull(id);
              }
              visual = scene.addIslandTile(data, vegetationFor?.(tile.bounds), [
                ...(scenery?.inTile(tile.bounds) ?? []),
                ...carSites.map(site => ({ id: site.id, model: site.definition.model, position: site.pose.position,
                  yaw: site.pose.yaw, scale: [site.scale, site.scale, site.scale] as const, bounds: site.bounds })),
              ]);
            } catch (error: unknown) {
              for (const { id } of carSites) { removeParkedHull(id); parkedHullShapes.delete(id); }
              if (body) physics.removeBody(body);
              throw error;
            }
            for (const site of carSites) {
              residentParking.set(site.id, site);
              parked.set(site.id, createVehicleInstance(site.id, site.definition, site.pose));
            }
            let removed = false;
            return { dispose() {
              if (removed) return;
              removed = true;
              for (const { id } of carSites) {
                if (parked.get(id)?.tryRelease() === false) throw new Error('An occupied car cannot unload.');
                parked.delete(id);
                residentParking.delete(id);
                removeParkedHull(id);
                parkedHullShapes.delete(id);
              }
              try { if (body) physics.removeBody(body); } finally { visual.dispose(); }
            } };
          },
          dispose() { /* Detached mesh data is collected after tile release. */ },
        };
      },
    });
    const around = (position: { x: number; z: number }, radius: number): Bounds => ({
      min: { x: position.x - radius, z: position.z - radius }, max: { x: position.x + radius, z: position.z + radius } });
    const criticalTiles = (radius: number) => combined(
      tilesIn(around(getPlayerPose().position, radius)),
      mounted ? [world.getTileAt({ x: mounted.site.pose.position[0], z: mounted.site.pose.position[2] })] : [],
      tilesIn(around(physics.getPose(marker).position, 5)));
    const relevance = () => {
      const viewBounds = scene.getGroundViewBounds();
      const expand = (padding: number): Bounds => ({
        min: { x: viewBounds.min.x - padding, z: viewBounds.min.z - padding },
        max: { x: viewBounds.max.x + padding, z: viewBounds.max.z + padding } });
      const protectedTiles = criticalTiles(1.1);
      return { protected: protectedTiles, wanted: combined(protectedTiles, tilesIn(expand(2))),
        retained: combined(protectedTiles, tilesIn(expand(4))) };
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
    const minimap = overview ? null : createMinimap(host, ISLAND_BOUNDS, minimapImage ??= buildMinimapImage(
      ISLAND_BOUNDS, getIslandMapLayers(), DISTRICT_BUILDINGS.map(plot => plot.bounds)), playerSpawn);
    const input = createKeyboardInput(window, document);
    const debug = createDebugOverlay(host, scene.setDebugVisibility);
    const vehicleHint = document.createElement('p');
    vehicleHint.id = 'vehicle-hint';
    vehicleHint.setAttribute('role', 'status');
    vehicleHint.hidden = true;
    if (!overview) document.querySelector('.scene-controls')?.append(vehicleHint);
    let noSafeExit = false;
    function nearbyVehicle(): ParkingSite | null {
      const position = player.getPose().position;
      let nearest: ParkingSite | null = null, distance = VEHICLE_ENTRY_RADIUS;
      for (const site of residentParking.values()) {
        const { id } = site;
        const status = parked.get(id)?.snapshot();
        if (!status || Object.keys(status.occupants).length) continue;
        const [x, , z] = site.pose.position;
        const d = Math.hypot(x - position.x, z - position.z);
        const hull = parkedHulls.get(id);
        if (d >= distance || !hull || !physics.canReachBody(position, { x, y: position.y, z }, hull)) continue;
        nearest = site;
        distance = d;
      }
      return nearest;
    }
    function interactWithVehicle(): void {
      if (mounted) {
        const { site, pose, vehicle } = mounted;
        // Current mounted pose, rather than the original parking bay. F027
        // can update it without changing access or exit-footprint policy.
        const yaw = 2 * Math.atan2(pose.rotation.y, pose.rotation.w);
        const candidates = vehicleExitCandidates(site.definition,
          { position: [pose.position.x, pose.position.y, pose.position.z], yaw }, site.scale);
        const radius = PLAYER_HALF_EXTENTS.x;
        for (const spot of candidates) {
          if (!streaming.isReady(tilesIn(around(spot, radius + .15)))) continue;
          if ([[0,0], [radius,0], [-radius,0], [0,radius], [0,-radius]].some(([x,z]) =>
            surfaceAt({ x: spot.x + x!, z: spot.z + z! }) === 'water')) continue;
          const position = physics.findCharacterStand(spot, PLAYER_HALF_EXTENTS);
          if (!position) continue;
          const walker = createWalkingController(physics, scene.getGroundDirections(), PHYSICS_STEP_SECONDS, position);
          if (!vehicle.vacate('driver', VEHICLE_DRIVER)) { walker.dispose(); continue; }
          player = walker;
          mounted = null;
          noSafeExit = false;
          return;
        }
        noSafeExit = true;
        return;
      }
      const site = nearbyVehicle();
      if (!site) return;
      const vehicle = parked.get(site.id);
      if (!vehicle?.occupy('driver', VEHICLE_DRIVER)) return;
      const [x, y, z] = site.pose.position;
      mounted = { site, vehicle, pose: { position: { x, y: y + PLAYER_HALF_EXTENTS.y, z },
        rotation: { x: 0, y: Math.sin(site.pose.yaw / 2), z: 0, w: Math.cos(site.pose.yaw / 2) } } };
      player.dispose();
    }
    let playerTile = world.getTileAt(playerSpawn);
    let waitingForCollision = false;
    const clock = createFixedStepClock(() => {
      waitingForCollision = !streaming.isReady(criticalTiles(0.5));
      if (waitingForCollision) return false;
      if (!mounted) player.step(profiler?.getMovement() ?? input.getSnapshot());
      physics.step();
      if (input.takeInteract() && !overview && profileMode !== 'benchmark') interactWithVehicle();
      playerTile = world.getTileAt(getPlayerPose().position);
      return true;
    });
    let timing = { steps: 0, alpha: 0, backlogSeconds: 0 };

    const profiler = profileMode === '1' || profileMode === 'benchmark'
      ? createProfilingView({ host, mode: profileMode, requestedBackend: query.get('backend') === 'webgl2' ? 'webgl2' : 'auto',
        getMeasurements: () => {
          const s = scene.getSnapshot();
          return { backend: s.backend, width: s.width, height: s.height, pixelRatio: s.pixelRatio, qualityTier: s.qualityTier,
            steps: timing.steps, backlogSeconds: timing.backlogSeconds };
        },
      }) : null;
    const smokeMode = query.get('smoke');
    if (query.get('inspect') === '1' || smokeMode === 'auto' || smokeMode === 'webgl2') {
      profiler?.cancelBenchmark('Disable inspection and backend smoke to benchmark.');
    }
    const selectAmbient = createAmbientSelector(ambientSites);
    let nextAmbientUpdate = -Infinity;
    let ambientPosition = getPlayerPose().position;
    let ambientSpeed = 0;
    const quality = createQualityController(qualityMode);
    const qualityView = overview ? null : createQualityView(host, qualityMode, next => {
      if (qualityMode === next) return;
      if (profileMode === 'benchmark') profiler?.cancelBenchmark('Graphics quality changed; reload for a fixed-quality benchmark.');
      qualityMode = next;
      applyQuality(quality.setMode(next));
    });
    function applyQuality(tier: ReturnType<typeof quality.getTier>): void {
      scene.setQualityTier(tier);
      nextAmbientUpdate = -Infinity;
      if (!QUALITY_SETTINGS[tier].optionalDetails) {
        scene.setAmbientDetails(selectAmbient(ambientPosition, scene.getGroundViewBounds(), 0, false));
      }
      qualityView?.update(tier);
    }
    const resetQuality = () => quality.reset();
    document.addEventListener('visibilitychange', resetQuality);
    applyQuality(quality.getTier());
    const publish = (): void => {
      if (query.get('inspect') === '1') view.showSceneDiagnostics(JSON.stringify({ ...scene.getSnapshot(), physics: physics.getSnapshot(),
        parked: [...parked.values()].map(vehicle => vehicle.snapshot()).sort((a,b) => a.id.localeCompare(b.id)),
        streaming: { ...streaming.getSnapshot(), waitingForCollision },
        world: { ...world.getSnapshot(), playerTile: world.getSnapshot().disposed ? null : playerTile },
        parkedHullCount: parkedHulls.size,
        interaction: { mounted: mounted?.site.id ?? null, noSafeExit },
        player: { disposed: !mounted && player.getSnapshot().disposed,
          groundSurface: !mounted && player.getSnapshot().disposed ? null : surfaceAt(getPlayerPose().position),
          pose: !mounted && player.getSnapshot().disposed ? null : getPlayerPose(),
          renderedPose: !mounted && player.getSnapshot().disposed ? null : getPlayerPose(timing.alpha) },
        groundDirections: scene.getGroundDirections(), timing, input: input.getSnapshot(), marker: physics.getSnapshot().disposed ? null : physics.getPose(marker),
        renderedMarker: physics.getSnapshot().disposed ? null : physics.getPose(marker, timing.alpha) }));
    };
    const renderFrame = (time: number) => {
      const pose = getPlayerPose(timing.alpha);
      const message = mounted ? noSafeExit ? 'No safe place to exit' : 'E · Exit vehicle'
        : !overview && profileMode !== 'benchmark' && nearbyVehicle() ? 'E · Enter vehicle' : '';
      if (vehicleHint.textContent !== message) {
        vehicleHint.textContent = message;
        vehicleHint.hidden = !message;
      }
      if (ambientSites.length && QUALITY_SETTINGS[quality.getTier()].optionalDetails) {
        const position = getPlayerPose().position;
        if (timing.steps) {
          ambientSpeed = Math.hypot(position.x - ambientPosition.x, position.z - ambientPosition.z)
            / (timing.steps * PHYSICS_STEP_SECONDS);
        }
        ambientPosition = position;
        if (time >= nextAmbientUpdate) {
          scene.setAmbientDetails(selectAmbient(position, scene.getGroundViewBounds(), ambientSpeed, true));
          nextAmbientUpdate = time + 125;
        }
      }
      scene.renderFrame(physics.getPose(marker, timing.alpha), pose, !mounted);
      minimap?.update(pose.position);
    };
    const loop = startFrameLoop({
      requestFrame: callback => requestAnimationFrame(callback),
      cancelFrame: id => cancelAnimationFrame(id),
      render: time => {
        const debugActive = debug.active();
        if (debugActive) profiler?.cancelBenchmark('Close diagnostics and reload to benchmark without the overlay.');
        if (!document.hidden) {
          const next = quality.sample(time);
          if (next) applyQuality(next);
        }
        profiler?.startFrame();
        let physicsMs = 0;
        if (profiler?.isRecording()) {
          profiler.measure('streaming', () => streaming.update(relevance()));
          const sampled = debugActive ? performance.now() : undefined;
          timing = profiler.measure('simulation', () => clock.advance(time));
          if (sampled !== undefined) physicsMs = performance.now() - sampled;
          profiler.measure('render', () => renderFrame(time));
        } else {
          streaming.update(relevance());
          const sampled = debugActive ? performance.now() : undefined;
          timing = clock.advance(time);
          if (sampled !== undefined) physicsMs = performance.now() - sampled;
          renderFrame(time);
        }
        profiler?.endFrame();
        if (debugActive) debug.update(time, () => {
          const rendering = scene.getSnapshot();
          const tiles = streaming.getSnapshot();
          return { backend: rendering.backend, triangles: rendering.triangles, drawCalls: rendering.drawCalls,
            activeTiles: tiles.active, pendingLoads: tiles.pendingLoads, actors: physics.getSnapshot().characters + 1,
            physicsMs, quality: qualityLabel(rendering.qualityTier) };
        });
        publish();
      },
      onError: failScene,
    });
    return {
      backend: scene.backend,
      async dispose() {
        loop.stop();
        document.removeEventListener('visibilitychange', resetQuality);
        qualityView?.dispose();
        profiler?.dispose();
        debug.dispose();
        minimap?.dispose();
        input.dispose();
        vehicleHint.remove();
        mounted?.vehicle.dispose();
        mounted = null;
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
    assets = await loadAssetRegistry();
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
