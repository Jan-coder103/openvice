import { createCityPoiIndex } from './city-pois.ts';
import type { CityPoi, PoiPosition } from './city-pois.ts';
import { createCityPoiLedger, freshCityPoiProgress } from './city-poi-progress.ts';
import { createInteriorSession } from '../gameplay/interior-session.ts';
import { createDeliveries } from '../gameplay/deliveries.ts';
import { createVehicleJobs } from '../gameplay/vehicle-jobs.ts';
import { createEmergencyCalls } from '../gameplay/emergency.ts';
import { createFishing, fishingPrompts } from '../gameplay/fishing.ts';
import { createMarket, MARKET_ITEMS } from '../gameplay/market.ts';
import { applyTreatment, applyDeathSettlement } from '../gameplay/hospital.ts';
import { MOTEL_PRICE, sleepAdvance } from '../gameplay/motel.ts';
import { quoteFuel, confirmFuel } from '../gameplay/fuel.ts';
import { SERVICE_PRICES, payRepair } from '../gameplay/workshop.ts';
import { repairVehicleController } from '../vehicles/controller.ts';
import { createPoiServiceView } from '../ui/poi-services.ts';
import type { PoiChoice } from '../ui/poi-services.ts';
import { createDeliveryView } from '../ui/delivery.ts';
import type { MapLandmark } from '../ui/minimap.ts';
import { facadeMesh, originalDetailMesh } from './city-authored-art.ts';
import './editor.css';
import type { AssetRegistry } from '../assets/index.ts';
import { createEditorCatalog } from '../assets/catalog.ts';
import type { EditorCatalog } from '../assets/catalog.ts';
import type { QualityTier } from '../quality/index.ts';
import { createFixedStepClock, PHYSICS_STEP_SECONDS, startFrameLoop } from '../core/index.ts';
import type { PhysicsPose } from '../core/index.ts';
import { createKeyboardInput } from '../input/index.ts';
import { movementAxes } from '../input/movement.ts';
import { combinedLift, touchModeForVehicleKind } from '../input/touch-mode.ts';
import { createPhysicsSimulation } from '../physics/index.ts';
import type { PhysicsBody } from '../physics/index.ts';
import { PLAYER_HALF_EXTENTS, createWalkingController } from '../player/index.ts';
import { createPlayerHealth, impactHealthCost } from '../player/health.ts';
import { createBenchSitting } from '../player/bench-sitting.ts';
import { createPlayerKnockdown } from '../player/knockdown.ts';
import { AIM_PACE, createCombatSession, pointerHeading, touchAimTarget } from '../combat/index.ts';
import { createCombatInput } from '../input/combat.ts';
import { createCombatView } from '../ui/combat.ts';
import { createWantedView } from '../ui/wanted.ts';
import { createPedestrianController, DRIVER_PULL_SECONDS }
  from '../pedestrians/lane-controller.ts';
import { adoptedReleaseDue, TAKEOVER_MAX_ADOPTED, takeoverEligible }
  from '../traffic/takeover.ts';
import { pedestrianTargetCount, RESIDENT_HALF_HEIGHT, RESIDENT_RADIUS } from '../pedestrians/index.ts';
import { createWildlife } from '../wildlife/index.ts';
import { createPolice } from '../police/index.ts';
import { createPoliceRoutes } from '../police/routes.ts';
import { applyArrestSettlement } from '../gameplay/arrest.ts';
import { ambienceLevels } from '../gameplay/ambience.ts';
import { TRAFFIC_DRIVER_SEATS, TRAFFIC_VEHICLES } from '../traffic/fleet.ts';
import { cityActorMarkerSites } from './city-actor-markers.ts';
import { createCityLifeContext } from './city-life-context.ts';
import { isSwimmableAt } from '../world/world-source.ts';
import { createMainScene } from '../rendering/index.ts';
import type { MainScene } from '../rendering/index.ts';
import type { LightPhase } from '../rendering/day-night.ts';
import { createAudioSession, propImpactMaterial } from '../audio/index.ts';
import { createPropRegistry } from '../props/index.ts';
import type { PropDefinition } from '../props/index.ts';
import {
  canEvictProp, CITY_PROP_CAP, isPropInView, propHomeOccupied,
  propImpactCollision, propImpactSoundSpeed, propLampOn,
  propPlacementDefinition, wantsProp,
} from '../props/policy.ts';
import type { FootstepSurface } from '../audio/index.ts';
import type { SavedAudio } from '../gameplay/local-save.ts';
import { createAtmosphereClock, createPauseGate } from '../gameplay/session-atmosphere.ts';
import { createWallet } from '../gameplay/wallet.ts';
import { resolveTeleportPoint } from '../gameplay/teleport.ts';
import { createTouchControls, createTouchFullscreen, createTouchPause } from '../ui/touch-controls.ts';
import { combineCameraOrbit, createCameraHeading, createCameraLens } from '../rendering/camera.ts';
import { buildMinimapImage, createMinimap } from '../ui/minimap.ts';
import { createHealthView } from '../ui/health.ts';
import { createSettingsPanel } from '../ui/settings-panel.ts';
import { createWalletView } from '../ui/wallet.ts';
import { createCloudTransitionView } from '../ui/cloud-transition.ts';
import { vehicleDefinitionFor } from '../vehicles/definitions.ts';
import type { VehicleKindDefinition } from '../vehicles/definitions.ts';
import {
  applyVehicleControllerImpact, chargeVehicleControllerFuel, createVehicleController,
  setVehicleControllerFuel, stepVehicleController, stepVehicleDamageCountdown,
  resetVehicleControllerMotion, syncVehicleController,
} from '../vehicles/controller.ts';
import type { VehicleControllerEvent, VehicleControllerState } from '../vehicles/controller.ts';
import { motorcycleLean } from '../vehicles/motorcycle.ts';
import { explosionPlayerDamage } from '../vehicles/damage.ts';
import { createFuelView } from '../ui/fuel.ts';
import {
  acceptCityBoatMotion, canEnterCityVehicle, canExitCityVehicle, cityBoatPoseValid,
  cityDryVehicleSupport, cityVehicleReachTarget,
  cityEmergencyFuelQuote, cityLandingHeight, citySurfaceTraction,
  cityWaterLevelMatches,
  cityTerrainDatum, cityVehicleExitCandidates, cityVehicleFootprintPoints,
  cityVehicleHalfExtents, cityVehicleSeat, cityVehicleTheftReport,
} from './city-vehicles.ts';
import type { CityDocument, Placement } from './city.ts';
import { CITY_TILE_CELLS, tileKey } from './city.ts';
import { compileChunk } from './city-compiler.ts';
import { buildCityCoast } from './city-coast.ts';
import { cityChunkSurface, cityOverview, cityWater } from './city-view-data.ts';
import { buildCityRoadMesh } from './city-road-mesh.ts';
import { cityLaneGraph, joinedRoadView } from './city-road-network.ts';
import { footprintCorners, objectEntry } from './city-objects.ts';
import { cityPlacementPose, cityPlayPlacements, cityPlacementCollider, combineCityColliders } from './city-placement-art.ts';
import { createCityStandingValidator, createCityTraffic, playPlacementKind, validateCitySpawn } from './city-traffic.ts';
import type { CityTraffic } from './city-traffic.ts';
import { cityWorldSource } from './city-world-source.ts';
import { requireCapability } from '../world/world-source.ts';
import {
  CITY_PROGRESS_FRESH_DAY_OFFSET, CITY_PROGRESS_VERSION, cityProgressWarning,
  createCityProgressWriter, normalizeLoadedCityProgress,
} from './city-progress.ts';
import type { CityProgress, CityProgressStore, CityProgressVehicle }
  from './city-progress.ts';
import { CUSTOM_CAR_GROUPS, CUSTOM_GROUND_GROUPS } from './traffic.ts';
import type { Point } from '../world/island.ts';
import { getPlantTrunks } from '../world/vegetation.ts';
import { createCityLotDressing, cityLotTileMesh, appendLotMesh, cityLotPatchAt } from './city-lot-dressing.ts';
import { createCitySolidIndex, createCitySupportIndex } from './city-support.ts';
import { cityBenchLineOfSight, cityBenchSeats, cityBuildingInside, cityLampSite, cityModelId, citySwimEnvironment, findSpawnStand } from './city-play-fixtures.ts';
import { buildingOccludesPlayer } from '../rendering/occlusion-bubble.ts';
import { cityLegacyPlants } from './legacy-plants.ts';
import { createDebugOverlay } from '../debug/index.ts';
import { buildArrowGeometry } from '../debug/traffic-arrows.ts';
import type { ArrowPath } from '../debug/traffic-arrows.ts';

/**
 * F139 integrated Custom Map play, extended by F147 (D-203) into the
 * shared basis for editor Play and full-value menu Play: day/night,
 * weather, sound, swimming, health/wallet, pause/settings, minimap with
 * teleport, benches, tracks and night lights run in both modes. Only
 * menu mode reads and writes the per-city progress store; editor Play
 * never touches it and the editor document/undo history survive the
 * round trip. F148 adds life through the shared controllers:
 * pedestrians on foot lanes, actor-marker figures/animals, player-near
 * traffic with signals/honk/bypass, police/wanted/arrest, weapons and
 * player knockdown. F149 adds complete vehicles on the shared vehicle
 * controller (every catalog kind operable, damage/fuel/theft); POI
 * roles stay F150.
 * Residency is bounded: 5x5 detail tiles, all placements overlapping
 * the resident neighborhood, at most 16 drivable bodies and 10
 * traffic cars (original cap, no silent density cut).
 */
const dt = PHYSICS_STEP_SECONDS;
const yawOf = (pose: PhysicsPose) => 2 * Math.atan2(pose.rotation.y, pose.rotation.w);
type MapLayerKind = 'water' | 'shallows' | 'grass' | 'asphalt' | 'concrete' | 'dirt' | 'sand' | 'wood';
/**
 * Minimap art from the document alone: terrain cells aggregated into
 * dominant-surface blocks (run-merged per row, bounded rect count),
 * roads as asphalt ribbons along their routes, building footprints as
 * bounded rects. No per-cell polygons.
 */
function cityMinimapImage(doc: CityDocument, catalog: EditorCatalog,
    source: ReturnType<typeof cityWorldSource>, landmarks: readonly MapLandmark[]): string {
  const half = doc.extent / 2;
  const bounds = { min: { x: -half, z: -half }, max: { x: half, z: half } };
  const buildings = doc.placements.flatMap(p => {
    const entry = objectEntry(catalog, p.assetId);
    if (!entry || (!entry.category.startsWith('buildings') && !p.authored?.facade)) return [];
    const corners = footprintCorners(catalog, p);
    const min = { x: Math.min(...corners.map(c => c.x)), z: Math.min(...corners.map(c => c.z)) };
    const max = { x: Math.max(...corners.map(c => c.x)), z: Math.max(...corners.map(c => c.z)) };
    return [{ min, max, area: (max.x - min.x) * (max.z - min.z) }];
  }).sort((a, b) => b.area - a.area).slice(0, 1500)
    .map(({ min, max }) => ({ min, max }));
  return buildMinimapImage(bounds,
    source.mapLayers() as { kind: MapLayerKind; polygon: Point[] }[], buildings,
    landmarks);
}

export type CityPlaySettings = {
  audio: SavedAudio; quality: QualityTier; puddleReflections: boolean; wireframe: boolean;
  onSettings(s: SavedAudio): void; onQuality(t: QualityTier): void;
  onPuddleReflections(b: boolean): void; onWireframe(b: boolean): void;
};

type Options = {
  host: HTMLElement; assets: AssetRegistry; doc: CityDocument;
  forceWebGL: boolean; inspect: boolean; touch: boolean; quality: QualityTier;
  exit(): void; onError(error: unknown): void;
  /** F147: 'menu' is full-value Play with progress; default editor Play. */
  mode?: 'editor' | 'menu';
  /** Only menu mode reads/writes it; editor Play never touches progress. */
  progressStore?: CityProgressStore | null;
  settings?: CityPlaySettings;
  exitLabel?: string;
};

export async function playCity(options: Options) {
  const { host, assets, doc, forceWebGL, inspect, touch, exit, onError } = options;
  const mode = options.mode ?? 'editor';
  const progressStore = mode === 'menu' ? options.progressStore ?? null : null;
  const settings = options.settings;
  const exitLabel = options.exitLabel ?? 'Back to editor';
  const catalog = createEditorCatalog(assets);
  const legacyPlants = cityLegacyPlants(doc, catalog), lotDressing = createCityLotDressing(doc, catalog);
  // One immutable support index feeds the world source, the standing
  // validator and ground tracks: terrain, lot dressing, road/deck.
  const supportIndex = createCitySupportIndex(doc, {
    lotPatchAt: point => cityLotPatchAt(doc, lotDressing, point),
  });
  const solidIndex = createCitySolidIndex(doc, catalog,
    p => playPlacementKind(catalog, p), supportIndex.groundAt);
  const source = cityWorldSource(doc, supportIndex, solidIndex);
  const surfaceY = source.supportY;
  const spawnCheck = validateCitySpawn(doc, catalog);
  if (!spawnCheck.ok) throw Error(spawnCheck.error);
  const spawnPoint = spawnCheck.point;
  const spawnSupportY = spawnCheck.y;
  const spawn = { ...spawnPoint, y: spawnSupportY + PLAYER_HALF_EXTENTS.y + .04 };
  const joined = joinedRoadView(doc);
  // Menu progress: the checkpoint is revalidated against the current
  // document on every load (same revision included — an edited map can
  // bury it under a house or re-terraform its support). Balance,
  // health and day survive a fallback to the validated authored spawn.
  const standing = createCityStandingValidator(doc, catalog, { support: supportIndex, solids: solidIndex });
  const poiIndex = createCityPoiIndex(doc,catalog,source,standing);
  const poiLandmarks:MapLandmark[] = [{...spawnPoint,label:'S'},...poiIndex.landmarks];
  const loadedProgress = normalizeLoadedCityProgress(
    progressStore ? await progressStore.load() : null);
  const progress: CityProgress | null = loadedProgress.progress;
  const restored = progress?.place
    ? standing.validate(progress.place, { preferredY: progress.place.y }) : null;
  let checkpointFellBack = !!progress?.place && !restored?.ok;
  const deathSite=loadedProgress.respawned?poiIndex.sites.find(p=>p.role==='hospital'):undefined;
  let startPoint = restored?.ok ? restored.point : deathSite?.entrance??spawnPoint;
  let startSupportY = restored?.ok ? restored.y : deathSite?.entrance.y??spawnSupportY;
  let start = { ...startPoint, y: startSupportY + PLAYER_HALF_EXTENTS.y + .04 };
  let dayOffsetBase = progress?.dayOffset ?? CITY_PROGRESS_FRESH_DAY_OFFSET;

  const scene = await createMainScene(host, {
    forceWebGL, onError, rasterCoast: buildCityCoast(doc),
    player: { position: start, halfExtents: PLAYER_HALF_EXTENTS },
    vegetationAssets: assets, staticScenery: true, cityCatalogScenery: true,
    outdoorWeather: true, originalSites: false,
    residents: true, wildlife: true, trafficSignals: true,
    police: true, combat: true, deliveries: true,
    // Same SSR gate as the original world: resources only exist for
    // WebGPU, activation needs High + wet + enabled; WebGL2 and lower
    // tiers keep the rain-sky fallback in the terrain shader.
    fastRainReflections: true,
    occlusionOccluder: (eye, player) =>
      buildingOccludesPlayer(eye, player, cityBuildingInside(solidIndex), null),
    // Tracks consume the shared layer contract, capability-gated:
    // footprints/tyres follow the actor's level (deck vs underpass).
    trackSurface: (point, preferredY) => {
      if (!requireCapability(source, 'tracks')) return null;
      const hit = source.surfaceAt(point, preferredY);
      return hit.water ? null : { kind: hit.kind, y: hit.y };
    },
    dayNight: { offset: dayOffsetBase, running: true },
  });
  const physics = createPhysicsSimulation(dt);
  const cleanups: (() => void)[] = [];
  let disposed = false;
  let disposeInterior:()=>Promise<void> = async()=>{};
  // Session state shared by the save/pause/settings closures below;
  // assigned inside the try block before any of them can fire.
  let saveProgress: (force?: boolean) => Promise<boolean> =
    async () => false;
  // Playable (constructed) is not owned (published by the lifecycle):
  // no progress write before both, so a failed/aborted initialization
  // or a cancelled session that never owned the slot writes nothing.
  let playable = false;
  let updateProgressUi: () => void = () => {};
  const progressWriter = createCityProgressWriter(progressStore,
    () => updateProgressUi());
  async function dispose() {
    if (disposed) return;
    disposed = true;
    // Final flush awaited before teardown; a never-activated session
    // flushes nothing (writer gate) and cannot overwrite another tab.
    try { await saveProgress(true); } catch { /* must not block teardown */ }
    progressWriter.dispose();
    try {
      await disposeInterior();
      const errors: unknown[] = [];
      for (const remove of cleanups.splice(0).reverse())
        try { remove(); } catch (error) { errors.push(error); }
      if (errors.length) throw new AggregateError(errors, 'City play cleanup failed.');
    } finally {
      try { physics.dispose(); } finally { await scene.dispose(); }
    }
  }
  try {
    const water = scene.addIslandTile('city-play-water', { ...cityWater(doc), rainCover: false });
    cleanups.push(water.dispose);
    const tileSpan = CITY_TILE_CELLS * doc.cellSize, half = doc.extent / 2;
    const detail = new Map<string, { dispose(): void; body: PhysicsBody | null }>();
    // Readiness is session residency, bound onto the contract: exact
    // layer queries stay streaming-independent, systems that need
    // installed collision (swim shore exit) ask the source.
    source.bindReadiness(point => {
      const key = tileKey(Math.floor((point.x + half) / tileSpan),
        Math.floor((point.z + half) / tileSpan));
      const resident = detail.has(key);
      return { tiles: resident, collision: resident, ready: resident };
    });
    let overview: { dispose(): void } | undefined;
    let roadArt: { dispose(): void } | undefined, roadBody: PhysicsBody | null = null, roadKey = '';
    const siteArts = new Map<string, { art: { dispose(): void }; mesh: ReturnType<typeof facadeMesh> | ReturnType<typeof originalDetailMesh> }>();
    const modelArts = new Map<string, { signature: string; handle: { dispose(): void } }>();
    const lampSites = new Map<string, string>();
    let objectBody: PhysicsBody | null = null, objectKey = '', residentPlacementCount = 0;
    type Drive = {
      id: string; placement: Placement; definition: VehicleKindDefinition;
      body: PhysicsBody; art: { dispose(): void };
      halfX: number; halfY: number; halfZ: number;
      width: number; height: number; length: number;
      scale: [number, number, number];
      controller: VehicleControllerState;
      /** Water/air kinds ride a kinematic body the controller commands;
       * land kinds keep the dynamic driving chassis. */
      kinematic: boolean;
      /** Rotor phase for the helicopter art. */
      spin: number;
      /** Water datum offset below the water level (hull draft). */
      floatOffset: number;
      /** Blocked-move impact waiting for the damage feed. */
      pendingImpact: number;
      /** Wreck countdown expired while occupied: despawn on exit. */
      wreckExpired: boolean;
      /** Art origin offset baked at placement (0 for adopted traffic,
       * whose art was anchored at the body centre). */
      artOffset: { dx: number; dz: number };
      /** F149 traffic takeover: pull lock until this physics step. */
      adopted?: { unlockStep: number };
    };
    const drives = new Map<string, Drive>();
    const ledger=createCityPoiLedger(poiIndex,progress?.poi,n=>wallet.spend(n),()=>markDirty());
    const unavailablePlacement=(id:string)=>ledger.garageId()===id||ledger.delivered(id);
    let driving: Drive | undefined;
    // F149 knockable props: authored placements whose catalog model
    // maps to a shared prop definition become impact bodies near the
    // player (shared residency policy); farther away they stay the
    // static decoration/collider the editor authored. Traffic-light
    // placements stay signal-owned (see props/policy.ts).
    const propRegistry = createPropRegistry(assets);
    type CityProp = {
      placement: Placement; definition: PropDefinition;
      body: PhysicsBody; visual: ReturnType<MainScene['addProp']>;
      wasActive: boolean;
    };
    const cityProps = new Map<string, CityProp>();
    const deferredPropIds = new Set<string>();
    const propPlacements = doc.placements.flatMap(placement => {
      const definition = propPlacementDefinition(propRegistry.definitions, {
        model: cityModelId(catalog, placement),
        scale: placement.scale, role: placement.role,
        authoredTransform: !!(placement.authored?.detail
          || placement.authored?.facade || placement.authored?.axisScale),
      });
      return definition ? [{ placement, definition }] : [];
    });
    // Visible seated driver/rider while a vehicle is occupied (the
    // F148 traffic-driver pattern); the player art stays hidden.
    let drivingDriver: ReturnType<MainScene['addResident']> | undefined;
    // Burned-out wrecks never re-materialise this session.
    const wreckedIds = new Set<string>();

    const placementPose = (p: Placement) => cityPlacementPose(doc, catalog, p);

    // F149 vehicle persistence (schema v2): the last driven placed
    // vehicle is remembered per map (menu Play writes it, editor Play
    // only keeps it for the session so residency never resets it).
    // vehicleHome is its effective pose: residency selects and spawns
    // it there instead of at the authored placement, with fuel/damage.
    // Adopted traffic cars have no placement and are never stored;
    // other placed vehicles still reset across residency/session.
    type VehicleHome = CityProgressVehicle & { datumY: number };
    let lastVehicle: CityProgressVehicle | null = progress?.vehicle ?? null;
    let vehicleHome: VehicleHome | null = null;
    let vehicleFellBack = false;
    let vehicleStateDirty = false;
    const round3 = (value: number) => Math.round(value * 1000) / 1000;
    const captureVehicle = (drive: Drive): void => {
      if (drive.adopted || drive.controller.damage.exploded) return;
      const pose = physics.getPose(drive.body);
      // Never store a pose restore would reject (death/arrest mid-air,
      // sunk land vehicle, beached boat): the last valid home stands.
      if (drive.definition.kind === 'helicopter'
          && !drive.controller.grounded) return;
      const rawDatum = pose.position.y - drive.halfY;
      const datumY = drive.definition.medium === 'land'
        ? cityDryVehicleSupport(source.layersAt(pose.position), rawDatum - .04, .65)
        : rawDatum;
      if (datumY === null) return;
      if (drive.definition.medium === 'water'
          && !boatWaterAt(drive, pose.position.x, pose.position.z, yawOf(pose))) return;
      lastVehicle = {
        placementId: drive.placement.id,
        x: round3(pose.position.x), z: round3(pose.position.z),
        yaw: round3(yawOf(pose)), y: round3(datumY),
        fuel: Math.round(drive.controller.fuel * 10000) / 10000,
        integrity: Math.round(drive.controller.damage.integrity * 10000) / 10000,
      };
      vehicleHome = { ...lastVehicle, datumY };
      vehicleStateDirty = true;
    };
    const clearVehicleHome = (placementId?: string): void => {
      if (placementId && vehicleHome?.placementId !== placementId
          && lastVehicle?.placementId !== placementId) return;
      lastVehicle = null;
      vehicleHome = null;
      vehicleStateDirty = true;
    };
    /** Validate the saved vehicle against the current document:
     * placement still drivable, support/water/landing still safe.
     * Any failure returns the vehicle to its authored state. */
    const validateSavedVehicle = (): void => {
      if (!lastVehicle) return;
      const saved = lastVehicle;
      const placement = doc.placements.find(p => p.id === saved.placementId);
      const definition = placement
        ? vehicleDefinitionFor(placement.assetId) : undefined;
      const reject = () => {
        vehicleFellBack = true;
        lastVehicle = null;
        vehicleHome = null;
        vehicleStateDirty = true;
      };
      if (!placement || !definition?.available
          || playPlacementKind(catalog, placement) !== 'drivable'
          || wreckedIds.has(placement.id) || unavailablePlacement(placement.id)) return reject();
      const { entry, y: authoredY, scale } = placementPose(placement);
      const size = { width: entry.dimensions[0] * scale[0],
        height: entry.dimensions[1] * scale[1],
        length: entry.dimensions[2] * scale[2] };
      const halfExtents = cityVehicleHalfExtents(definition, size);
      const point = { x: saved.x, z: saved.z };
      const reach = Math.hypot(halfExtents.x, halfExtents.z);
      if (Math.abs(point.x) + reach >= half
          || Math.abs(point.z) + reach >= half) return reject();
      const footprint = cityVehicleFootprintPoints(
        { ...point, yaw: saved.yaw }, halfExtents);
      let datumY: number | null = null;
      if (definition.medium === 'water') {
        const level = source.waterAt(point)?.level;
        if (level === undefined || !footprint.every(at => {
          const atLevel = source.waterAt(at)?.level;
          return atLevel !== undefined
            && cityWaterLevelMatches(level, atLevel);
        })) return reject();
        const floatOffset = Math.max(0, Math.min(.6,
          source.waterLevelAt(placement.point) - authoredY));
        datumY = level - floatOffset;
      } else if (definition.kind === 'helicopter') {
        datumY = cityLandingHeight(
          footprint.map(at => source.supportY(at)));
        if (datumY === null) return reject();
      } else {
        const center = cityDryVehicleSupport(source.layersAt(point), saved.y, .85);
        if (center === null) return reject();
        let highest = center, lowest = center;
        for (const at of footprint.slice(1)) {
          const support = cityDryVehicleSupport(source.layersAt(at), center, .65);
          if (support === null) return reject();
          highest = Math.max(highest, support);
          lowest = Math.min(lowest, support);
        }
        if (highest - lowest > 1.1) return reject();
        datumY = highest;
      }
      if (saved.y !== undefined && Math.abs(datumY - saved.y) > .85)
        return reject();
      const top = datumY + size.height;
      if (footprint.some(at =>
        standing.footprintBlocked(at, .2, datumY!, top, placement.id)))
        return reject();
      vehicleHome = { ...saved, datumY };
    };

    function refreshResidency(center: Point, extra?: Point) {
      const centers = extra ? [center, extra] : [center];
      scene.setPoiSigns(poiIndex.sites.filter(p=>Math.hypot(p.entrance.x-center.x,p.entrance.z-center.z)<95).sort((a,b)=>Math.hypot(a.entrance.x-center.x,a.entrance.z-center.z)-Math.hypot(b.entrance.x-center.x,b.entrance.z-center.z)).slice(0,24).map(p=>{const dx=p.entrance.x-p.placement.point.x,dz=p.entrance.z-p.placement.point.z;return {...p.entrance,id:p.id,role:p.role,yaw:Math.atan2(dx,dz)};}));
      const wanted = new Set<string>();
      for (const at of centers) {
        const ctx = Math.floor((at.x + half) / tileSpan), ctz = Math.floor((at.z + half) / tileSpan);
        for (let tz = ctz - 2; tz <= ctz + 2; tz++) for (let tx = ctx - 2; tx <= ctx + 2; tx++) {
          if (tx < 0 || tz < 0 || tx * tileSpan >= doc.extent || tz * tileSpan >= doc.extent) continue;
          wanted.add(tileKey(tx, tz));
        }
      }
      let changed = false;
      for (const [key, item] of detail) if (!wanted.has(key)) {
        item.dispose(); if (item.body) physics.removeBody(item.body);
        detail.delete(key); changed = true;
      }
      for (const key of wanted) if (!detail.has(key)) {
        const [tx, tz] = key.split(':').map(Number) as [number, number];
        const chunk = compileChunk(doc, tx, tz);
        const lot = lotDressing.tiles.get(key);
        const plants = [...legacyPlants.filter(p => p.origin.x >= chunk.bounds.minX && p.origin.x < chunk.bounds.maxX && p.origin.z >= chunk.bounds.minZ && p.origin.z < chunk.bounds.maxZ), ...(lot?.plants ?? [])];
        const surface = { ...appendLotMesh(cityChunkSurface(chunk), cityLotTileMesh(doc, chunk, lot)), rainCover: false };
        const art = scene.addIslandTile('city-play-' + key, surface, plants);
        const body = chunk.collider
          ? physics.createStaticTriangleMesh(chunk.collider, false, plants.flatMap(getPlantTrunks), CUSTOM_GROUND_GROUPS) : null;
        detail.set(key, { dispose: art.dispose, body });
        changed = true;
      }
      if (changed) {
        overview?.dispose();
        overview = scene.addIslandTile('city-play-overview', { ...cityOverview(doc, new Set(detail.keys())), rainCover: false });
      }
      // Roads whose corridor intersects the resident area (+ margin).
      const reach = tileSpan * 2.5 + 90;
      const edges = joined.roadEdges.filter(edge => edge.points.some(p =>
        centers.some(at => Math.abs(p.x - at.x) < reach && Math.abs(p.z - at.z) < reach)));
      const nextRoadKey = edges.map(e => e.id).join(',');
      if (nextRoadKey !== roadKey) {
        roadKey = nextRoadKey;
        roadArt?.dispose(); roadArt = undefined;
        if (roadBody) { physics.removeBody(roadBody); roadBody = null; }
        if (edges.length) {
          const mesh = buildCityRoadMesh(joined, edges);
          roadArt = scene.addIslandTile('city-play-roads', mesh);
          if (mesh.collider)
            roadBody = physics.createStaticTriangleMesh(mesh.collider, false, [], CUSTOM_GROUND_GROUPS);
        }
      }
      // Spatial residency rather than a global nearest-N/source quota. Every
      // eligible model in the playable neighborhood is admitted, including plants.
      const nearById = new Map<string, ReturnType<typeof cityPlayPlacements>[number]>();
      for (const at of centers)
        for (const item of cityPlayPlacements(doc, catalog, at))
          if (!nearById.has(item.p.id)) nearById.set(item.p.id, item);
      const near = [...nearById.values()];
      // The remembered vehicle lives at its home pose, not its authored
      // placement: select it by home distance, never by authored spot.
      const homeNear = vehicleHome !== null && centers.some(at =>
        Math.abs(vehicleHome!.x - at.x) < tileSpan * 2.5 + 32
        && Math.abs(vehicleHome!.z - at.z) < tileSpan * 2.5 + 32);
      const drivableAll = requireCapability(source, 'completeVehicles')
        ? near.filter(({ p }) => playPlacementKind(catalog, p) === 'drivable'
          && !wreckedIds.has(p.id) && !unavailablePlacement(p.id)
          && (p.id !== vehicleHome?.placementId || homeNear)) : [];
      if (homeNear && vehicleHome
          && !drivableAll.some(({ p }) => p.id === vehicleHome!.placementId)) {
        const placement = doc.placements.find(
          p => p.id === vehicleHome!.placementId);
        if (placement && !wreckedIds.has(placement.id) && !unavailablePlacement(placement.id))
          drivableAll.unshift({ p: placement, d: 0 });
      }
      const drivable = drivableAll
        .sort((a, b) => Number(b.p.id === vehicleHome?.placementId)
          - Number(a.p.id === vehicleHome?.placementId))
        .slice(0, 16);
      const drivableIds = new Set(drivable.map(({ p }) => p.id));
      if (driving) drivableIds.add(driving.placement.id);
      const nextObjectKey = near.map(({ p }) => p.id).sort().join(',') + '|'
        + [...drivableIds].sort().join(',')
        + '|' + [...cityProps.keys()].sort().join(',')
        + '|' + (vehicleHome?.placementId ?? '');
      if (nextObjectKey === objectKey) return;
      objectKey = nextObjectKey; residentPlacementCount = near.length;
      // Resident street lamps feed the night-light layer; stale sites
      // are removed so glow never outlives its placement.
      const wantedLamps = new Map<string, ReturnType<typeof cityLampSite>>();
      for (const { p } of near) {
        const site = cityLampSite(doc, catalog, p);
        if (site) wantedLamps.set(site.id, site);
      }
      for (const id of lampSites.keys()) if (!wantedLamps.has(id)) {
        scene.removeStreetLight(id); lampSites.delete(id);
      }
      for (const [id, site] of wantedLamps) {
        if (!site) continue;
        const signature = [...site.base, ...site.headOffset].join(',');
        if (lampSites.get(id) === signature) continue;
        scene.updateStreetLight(id, site.base, true, site.headOffset);
        lampSites.set(id, signature);
      }
      for (const [id, drive] of drives)
        if (!drivableIds.has(id) && drive !== driving && !drive.adopted) {
          // Residency change keeps the remembered vehicle's exact
          // pose/fuel/damage; it respawns there, not authored.
          if (id === vehicleHome?.placementId) captureVehicle(drive);
          drive.art.dispose(); physics.removeBody(drive.body); drives.delete(id);
        }
      for (const { p } of drivable) if (!drives.has(p.id)) {
        const { entry, y: authoredY, scale, position } = placementPose(p);
        const definition = vehicleDefinitionFor(p.assetId)!;
        const width = entry.dimensions[0] * scale[0], height = entry.dimensions[1] * scale[1];
        const length = entry.dimensions[2] * scale[2];
        const r = Math.hypot(width, length) / 2;
        // Remembered vehicle spawns at its home pose with saved
        // fuel/damage; the art offset from the authored placement is
        // preserved so the model sits on the body exactly as authored.
        const home = vehicleHome?.placementId === p.id ? vehicleHome : null;
        const spawnPoint = home ? { x: home.x, z: home.z } : p.point;
        const spawnYaw = home ? home.yaw : p.yaw;
        const y = home ? home.datumY : authoredY;
        const offsetX = position[0] - p.point.x;
        const offsetZ = position[2] - p.point.z;
        const offsetCos = Math.cos(spawnYaw - p.yaw);
        const offsetSin = Math.sin(spawnYaw - p.yaw);
        const artPosition: [number, number, number] = home
          ? [home.x + offsetX * offsetCos + offsetZ * offsetSin, y,
            home.z - offsetX * offsetSin + offsetZ * offsetCos]
          : position;
        const art = scene.addVehicle({
          id: 'custom-car:city-play:' + p.id,
          model: (entry.source as { modelId: string }).modelId as never,
          position: artPosition, yaw: spawnYaw, scale,
          bounds: { min: { x: spawnPoint.x - r, z: spawnPoint.z - r }, max: { x: spawnPoint.x + r, z: spawnPoint.z + r } },
        }, [width, height, length]);
        const halfExtents = cityVehicleHalfExtents(definition, { width, height, length });
        const kinematic = definition.medium !== 'land';
        const body = kinematic
          ? physics.createKinematicBody(
            { ...spawnPoint, y: y + halfExtents.y }, halfExtents, spawnYaw,
            { groups: CUSTOM_CAR_GROUPS, roadImpact: false })
          : physics.createDrivingBody({
            position: { ...spawnPoint, y: y + halfExtents.y + .04 },
            halfExtents, yaw: spawnYaw, mass: definition.massKg,
            collisionGroups: CUSTOM_CAR_GROUPS,
          });
        if (!kinematic) physics.setDrivingActive(body, false);
        drives.set(p.id, {
          id: 'custom-car:city-play:' + p.id, placement: p, definition, body, art,
          artOffset: { dx: position[0] - p.point.x,
            dz: position[2] - p.point.z },
          halfX: halfExtents.x, halfY: halfExtents.y, halfZ: halfExtents.z,
          width, height, length, scale,
          controller: createVehicleController(definition,
            { x: spawnPoint.x, y, z: spawnPoint.z, yaw: spawnYaw },
            home ? { fuel: home.fuel, integrity: home.integrity } : {}),
          kinematic, spin: 0,
          floatOffset: Math.max(0, Math.min(.6,
            source.waterLevelAt(p.point) - authoredY)),
          pendingImpact: 0, wreckExpired: false,
        });
      }
      if (objectBody) { physics.removeBody(objectBody); objectBody = null; }
      const statics = near.filter(({ p }) => !drivableIds.has(p.id)
        && !wreckedIds.has(p.id) && !unavailablePlacement(p.id) && p.role !== 'actor-marker'
        && p.id !== vehicleHome?.placementId
        && !cityProps.has(p.id));
      const facades = statics.filter(({ p }) => p.authored?.facade || p.authored?.detail);
      const models = statics.filter(({ p }) => !p.authored?.facade && !p.authored?.detail);
      // Change only groups whose membership changed. Add new references before
      // retiring old ones so overlapping resident art never flashes on a tile hop.
      const wantedModels = new Map<string, typeof models>();
      for (const item of models) {
        const entry = objectEntry(catalog, item.p.assetId)!, group = entry.id + ':' + (item.p.authored?.trim ?? '');
        const list = wantedModels.get(group) ?? []; list.push(item); wantedModels.set(group, list);
      }
      for (const [group, old] of modelArts) if (!wantedModels.has(group)) { old.handle.dispose(); modelArts.delete(group); }
      for (const [group, members] of wantedModels) {
        const signature = members.map(({ p }) => p.id).sort().join(','), old = modelArts.get(group);
        if (signature === old?.signature) continue;
        const handle = scene.addDecorations(members.map(({ p }) => {
          const { entry, scale, position } = placementPose(p);
          const r = Math.hypot(entry.dimensions[0] * scale[0], entry.dimensions[2] * scale[2]) / 2 + 1;
          return { id: 'city-play:' + p.id, staticBatch: 'city-play:' + group, model: (entry.source as { modelId: string }).modelId as never,
            position, yaw: p.yaw, scale, ...(p.authored?.trim ? { trim: p.authored.trim } : {}),
            bounds: { min: { x: p.point.x - r, z: p.point.z - r }, max: { x: p.point.x + r, z: p.point.z + r } } };
        }));
        old?.handle.dispose(); modelArts.set(group, { signature, handle });
      }
      const wantedSites = new Set(facades.map(({ p }) => p.id));
      for (const [id, site] of siteArts) if (!wantedSites.has(id)) { site.art.dispose(); siteArts.delete(id); }
      for (const { p } of facades) if (!siteArts.has(p.id)) {
        const mesh = p.authored?.detail ? originalDetailMesh(p) : facadeMesh(p);
        siteArts.set(p.id, { mesh, art: scene.addIslandTile('city-facade:' + p.id, mesh) });
      }
      // Shared collision construction: the editor shows these exact shapes.
      const collision = combineCityColliders(statics.map(({ p }) => { const site = siteArts.get(p.id); return site ? site.mesh.collider : cityPlacementCollider(doc, catalog, p); }));
      if (collision) objectBody = physics.createStaticTriangleMesh(collision, false, [], CUSTOM_GROUND_GROUPS);
    }
    // Shared prop residency (props/policy.ts): activate near the
    // player, evict only far+unseen, defer occupied homes, cap the
    // active set. Static art/collision rebuilds around the active
    // set through refreshResidency's object key.
    function updateCityProps(focus: PhysicsPose['position'],
        view: { min: Point; max: Point }): void {
      let changed = false;
      for (const [id, prop] of cityProps) {
        const live = physics.getPose(prop.body).position;
        if (!canEvictProp(focus, prop.placement.point, live, live, view))
          continue;
        cityProps.delete(id);
        physics.removeBody(prop.body);
        prop.visual.dispose();
        if (prop.definition.id === 'street-light') {
          scene.removeStreetLight('city-play:' + id);
          lampSites.delete('city-play:' + id);
        }
        changed = true;
      }
      const candidates = propPlacements
        .filter(({ placement }) => !cityProps.has(placement.id)
          && wantsProp(focus, placement.point, view))
        .sort((a, b) =>
          Math.hypot(a.placement.point.x - focus.x,
            a.placement.point.z - focus.z)
          - Math.hypot(b.placement.point.x - focus.x,
            b.placement.point.z - focus.z));
      for (const { placement, definition } of candidates) {
        if (cityProps.size >= CITY_PROP_CAP) break;
        if (deferredPropIds.has(placement.id)
          && isPropInView(placement.point, view)) continue;
        const obstacles = [
          { x: focus.x, z: focus.z, radius: .5 },
          ...[...drives.values()].map(drive => {
            const pose = physics.getPose(drive.body).position;
            return { x: pose.x, z: pose.z, radius: 6 };
          }),
          ...[...cityProps.values()].map(prop => {
            const pose = physics.getPose(prop.body).position;
            const [x, y, z] = prop.definition.collider.halfExtents;
            return { x: pose.x, z: pose.z,
              radius: physics.isPropActive(prop.body)
                ? 2 * Math.hypot(x, y, z) : Math.hypot(x, z) };
          }),
        ];
        if (propHomeOccupied(placement.point, obstacles)) {
          deferredPropIds.add(placement.id);
          continue;
        }
        deferredPropIds.delete(placement.id);
        const { y } = placementPose(placement);
        const body = physics.createImpactProp(definition,
          { x: placement.point.x, y, z: placement.point.z },
          placement.yaw);
        try {
          cityProps.set(placement.id, { placement, definition, body,
            visual: scene.addProp(definition), wasActive: false });
        } catch (error) {
          physics.removeBody(body);
          throw error;
        }
        changed = true;
      }
      if (changed) refreshResidency(residencyCenter);
    }
    validateSavedVehicle();
    refreshResidency(startPoint);
    // Installed-collider gate: the document validator mirrors the
    // colliders, but only Rapier knows the real capsule clearance.
    // Query BVH is refreshed explicitly — no physics step has run yet.
    physics.refreshSceneQueries();
    const capsuleStand = (point: Point, supportY: number) => {
      const stand = physics.findCharacterStand(point, PLAYER_HALF_EXTENTS,
        undefined, false, supportY);
      return stand && physics.isCharacterClear(stand, PLAYER_HALF_EXTENTS) ? stand : null;
    };
    // The authored spawn keeps its tolerance: a capsule into a parked
    // car shifts to the nearest clear stand (rings to ~3.2 m) instead
    // of refusing the session or spawning inside the car. A restored
    // checkpoint is exact or falls back to the spawn search.
    let respawnTarget: PoiPosition={...spawnPoint,y:spawnSupportY};
    const spawnStand = (target: PoiPosition=respawnTarget) => findSpawnStand(target, target.y,
      (at, preferredY) => standing.validate(at, { preferredY, radius: .2 }),
      capsuleStand);
    let startStand: PhysicsPose['position'] | null = restored?.ok
      ? capsuleStand(startPoint, startSupportY) : spawnStand({...startPoint,y:startSupportY})?.stand ?? null;
    if (!startStand && (restored?.ok || deathSite)) {
      checkpointFellBack = true;
      startPoint = spawnPoint;
      startSupportY = spawnSupportY;
      refreshResidency(startPoint);
      physics.refreshSceneQueries();
      startStand = spawnStand()?.stand ?? null;
    }
    if (!startStand)
      throw Error('The start point is blocked by collision. Move it clear in the City editor.');
    start = startStand;
    cleanups.push(() => {
      overview?.dispose(); roadArt?.dispose();
      for (const { handle } of modelArts.values()) handle.dispose(); modelArts.clear();
      for (const item of detail.values()) item.dispose();
      for (const drive of drives.values()) drive.art.dispose();
      for (const prop of cityProps.values()) prop.visual.dispose();
      cityProps.clear();
      drivingDriver?.dispose();
      for (const site of siteArts.values()) site.art.dispose(); siteArts.clear();
      for (const id of lampSites.keys()) scene.removeStreetLight(id); lampSites.clear();
    });

    // Bounded traffic with real bodies so cars block the player and vice versa.
    let traffic: CityTraffic | null = null;
    const trafficArt = new Map<string, { art: { dispose(): void }; driver: ReturnType<MainScene['addResident']>; body: PhysicsBody; halfY: number; halfWidth: number; halfLength: number }>();
    function syncTraffic() {
      const snapshot = traffic?.snapshot() ?? [];
      const wanted = new Set(snapshot.map(car => car.id));
      for (const [id, item] of trafficArt) if (!wanted.has(id)) {
        item.art.dispose(); item.driver.dispose();
        physics.removeBody(item.body); trafficArt.delete(id);
      }
      for (const car of snapshot) {
        let item = trafficArt.get(car.id);
        if (!item) {
          const definition = TRAFFIC_VEHICLES[car.variant] ?? TRAFFIC_VEHICLES[0]!;
          const [width, height, length] = definition.size;
          const halfExtents = { x: width / 2 * .84, y: height / 2 * .84, z: length / 2 * .84 };
          const body = physics.createKinematicBody(
            { x: car.x, y: car.y + halfExtents.y + .02, z: car.z }, halfExtents, car.yaw,
            { groups: CUSTOM_CAR_GROUPS, roadImpact: true });
          try {
            const art = scene.addVehicle({
              id: 'traffic:city-play:' + car.id, model: definition.model as never,
              position: [car.x, car.y + .02, car.z], yaw: car.yaw, scale: [.84, .84, .84],
              bounds: { min: { x: car.x - length / 2 - 1, z: car.z - length / 2 - 1 }, max: { x: car.x + length / 2 + 1, z: car.z + length / 2 + 1 } },
            }, definition.size);
            // Visible driver/rider in every traffic vehicle (R088),
            // seated at the left seat; takeover stays F149.
            const driver = scene.addResident('traffic-driver:' + car.id);
            item = { art, driver, body, halfY: halfExtents.y, halfWidth: halfExtents.x, halfLength: halfExtents.z };
            trafficArt.set(car.id, item);
          } catch (error) { physics.removeBody(body); throw error; }
        }
        physics.moveKinematicBody(item.body, { x: car.x, y: car.y + item.halfY + .02, z: car.z }, car.yaw);
        scene.moveVehicle('traffic:city-play:' + car.id, [car.x, car.y + .02, car.z], car.yaw);
        // GLB-measured seat per variant (bus/truck cab at the
        // front, bicycle saddle behind centre), not one offset.
        const seat = TRAFFIC_DRIVER_SEATS[car.variant]
          ?? TRAFFIC_DRIVER_SEATS[0]!;
        item.driver.move({
          x: car.x + Math.cos(car.yaw) * seat.side
            + Math.sin(car.yaw) * seat.forward,
          z: car.z - Math.sin(car.yaw) * seat.side
            + Math.cos(car.yaw) * seat.forward,
          yaw: car.yaw, motion: 'idle', seconds: atmosphereClock.seconds,
          footY: car.y + seat.footY,
          ...(seat.riding ? { riding: { lean: 0 } }
            : { shopPose: 'sit' as const }),
        });
      }
    }
    function setTraffic(enabled: boolean) {
      if (enabled && !requireCapability(source, 'traffic')) enabled = false;
      if (enabled && !traffic) traffic = createCityTraffic(doc, { mode: 'play' });
      else if (!enabled && traffic) { traffic.dispose(); traffic = null; }
      syncTraffic();
      trafficButton.textContent = traffic ? 'Traffic: on' : 'Traffic: off';
      trafficButton.setAttribute('aria-pressed', String(!!traffic));
    }
    cleanups.push(() => {
      traffic?.dispose();
      for (const item of trafficArt.values()) { item.art.dispose(); item.driver.dispose(); }
    });


    // --- F149 complete vehicles: shared controller, city adapter. ---
    // Land kinds command the dynamic driving chassis (Rapier resolves
    // contacts, the controller commands velocity); water/air kinds are
    // kinematic: the controller integrates the pose, the adapter
    // validates it (water footprint/extent, flight clearance) and moves
    // the body, so art, body and controller can never drift apart.
    // Limits: kinematic hulls push dynamic bodies but take no momentum
    // from them (blocked moves feed impact instead); helicopter landing
    // needs flat dry footprint support, so roofs (solids, not support)
    // refuse landing; boat grounding is the hull slab meeting the bed.
    const drivePose = (drive: Drive) => {
      const pose = physics.getPose(drive.body);
      return { x: pose.position.x, y: pose.position.y - drive.halfY,
        z: pose.position.z, yaw: yawOf(pose) };
    };
    const driveSpeed = (drive: Drive) =>
      Math.hypot(drive.controller.vx, drive.controller.vz);
    function despawnDrive(drive: Drive): void {
      wreckedIds.add(drive.placement.id);
      clearVehicleHome(drive.placement.id);
      drive.art.dispose();
      physics.removeBody(drive.body);
      drives.delete(drive.placement.id);
      objectKey = ''; // residency rebuilds without the wreck
    }
    function handleVehicleEvents(drive: Drive,
        events: readonly VehicleControllerEvent[]): void {
      for (const event of events) {
        if (event === 'exploded') {
          // A wreck is never restored: forget it as the saved vehicle
          // now, not only when the wreck despawns.
          clearVehicleHome(drive.placement.id);
          const at = drivePose(drive), focus = focusPoint();
          const distance = Math.hypot(at.x - focus.x, at.z - focus.z);
          audio.playExplosion(distance);
          const blast = explosionPlayerDamage(distance);
          if (blast > 0) applyDamage(blast, true);
          pedestrians?.reportCrash({ x: at.x, z: at.z });
          // Chain reaction: neighbours take a heavy hit and may start
          // smoking on their own countdown, as in the original.
          for (const other of drives.values()) {
            if (other === drive || other.controller.damage.exploded) continue;
            const pose = drivePose(other);
            if (Math.hypot(pose.x - at.x, pose.z - at.z) <= 7)
              applyVehicleControllerImpact(other.controller, 14);
          }
          if (driving === drive) {
            audio.stopPlayerEngine();
            audio.updateCraft(null, dt);
            showNotice('Your vehicle exploded — get out');
          }
        } else if (event === 'wreck-expired') {
          // Never despawn under the player; exit finishes the job.
          if (driving === drive) drive.wreckExpired = true;
          else despawnDrive(drive);
        }
      }
    }
    /** Parked resident vehicles: damage countdown only, no motion. */
    function stepParkedVehicles(): void {
      for (const drive of [...drives.values()]) {
        // An explosion may respawn the player and evict other bodies
        // while walking this snapshot of the resident set.
        if (drive === driving || drives.get(drive.placement.id) !== drive) continue;
        const pose = drivePose(drive);
        syncVehicleController(drive.controller,
          { ...pose, vx: 0, vz: 0, yawRate: 0 });
        if (drive.pendingImpact > 0) {
          applyVehicleControllerImpact(drive.controller, drive.pendingImpact);
          drive.pendingImpact = 0;
        }
        // Parked land/hull vehicles do not need a full wheel/craft
        // integration or a kinematic command every fixed step.
        if (drive.definition.kind === 'helicopter' && !drive.controller.grounded) {
          const events = stepVehicleController(drive.controller,
            { throttle: 0, brake: 0, steer: 0, lift: -1 }, dt,
            { flight: flightEnvironment(drive) });
          physics.moveKinematicBody(drive.body,
            { x: drive.controller.x, y: drive.controller.y + drive.halfY,
              z: drive.controller.z }, drive.controller.yaw);
          handleVehicleEvents(drive, events);
        } else handleVehicleEvents(drive, stepVehicleDamageCountdown(drive.controller, dt));
      }
    }
    function boatWaterAt(drive: Drive, x: number, z: number, yaw: number): boolean {
      const half = { x: drive.halfX, z: drive.halfZ };
      const level = source.waterAt({ x, z })?.level;
      if (level === undefined) return false;
      const water = cityVehicleFootprintPoints({ x, z, yaw }, half)
        .map(point => {
          const local = source.waterAt(point)?.level;
          return local !== undefined && cityWaterLevelMatches(level, local);
        });
      return cityBoatPoseValid({ x, z, half, extentHalf: doc.extent / 2, water });
    }
    const boatValidAt = (drive: Drive, x: number, z: number, yaw: number,
        datumY: number): boolean => {
      return boatWaterAt(drive, x, z, yaw)
        && physics.isAircraftClear(drive.body,
          { x, y: datumY + drive.halfY, z }, { x: drive.halfX, y: drive.halfY, z: drive.halfZ }, yaw);
    };
    function flightEnvironment(drive: Drive) {
      const samples = (x: number, z: number, yaw: number) =>
        cityVehicleFootprintPoints({ x, z, yaw },
          { x: drive.halfX, z: drive.halfZ })
          .map(point => source.supportY(point));
      return {
        groundY: (x: number, z: number, yaw: number) =>
          cityTerrainDatum(samples(x, z, yaw), source.waterLevelAt({ x, z })),
        landingAt: (x: number, z: number, yaw: number) => {
          const heights = samples(x, z, yaw);
          const datum = cityTerrainDatum(heights, source.waterLevelAt({ x, z }));
          // Only near the ground may a landing capture the craft;
          // terrain-relative, so 64 m hills land like the pads do.
          if (drive.controller.y > datum + 4.25) return null;
          return cityLandingHeight(heights);
        },
        canMoveTo: (x: number, y: number, z: number, yaw: number) => {
          const reach = Math.hypot(drive.halfX, drive.halfZ);
          return Math.abs(x) + reach < half && Math.abs(z) + reach < half
            && source.readinessAt({ x, z }).ready
            && physics.isAircraftClear(drive.body,
              { x, y: y + drive.halfY, z },
              { x: drive.halfX, y: drive.halfY, z: drive.halfZ }, yaw);
        },
      };
    }
    function stepDrivingVehicle(axes: { horizontal: number; forward: number },
        sprint: boolean): void {
      const drive = driving!;
      const { controller, definition } = drive;
      // Driver-pull lock (original): no drive/exit until unlock.
      const locked = !!drive.adopted
        && physics.getStepCount() < drive.adopted.unlockStep;
      const command = locked
        ? { throttle: 0, brake: 1, steer: 0, lift: 0 }
        : {
        throttle: Math.max(0, axes.forward), brake: Math.max(0, -axes.forward),
        steer: -axes.horizontal,
        lift: definition.kind === 'helicopter'
          ? combinedLift(Number(input.isLiftPressed()) - Number(sprint),
            controls?.lift() ?? 0) : 0,
        };
      if (definition.medium === 'land') {
        const pose = physics.getPose(drive.body);
        const velocity = physics.getDrivingVelocity(drive.body);
        const contactY = pose.position.y - drive.halfY - .04;
        syncVehicleController(controller, {
          x: pose.position.x, y: pose.position.y - drive.halfY,
          z: pose.position.z, yaw: yawOf(pose), ...velocity,
        });
        const centreSupport = surfaceY(pose.position, contactY);
        const wetness = atmosphereClock.weather.asphaltWetness;
        const events = stepVehicleController(controller, command, dt, {
          integratePosition: false, fuelMetres: 0,
          // Per-wheel surface/traction from the WorldSource; curb height
          // is the support step against the vehicle centre (sidewalk
          // above carriageway), clamped so slopes only lean the body.
          sampleWheel: (x, z) => {
            const surface = source.surfaceAt({ x, z }, contactY);
            return {
              traction: citySurfaceTraction(surface.kind, wetness, surface.role),
              height: Math.max(-.6, Math.min(.6,
                surface.y - (centreSupport ?? surface.y))),
            };
          },
        });
        physics.setDrivingVelocity(drive.body,
          { vx: controller.vx, vz: controller.vz, yawRate: controller.yawRate });
        handleVehicleEvents(drive, events);
      } else if (definition.medium === 'water') {
        const before = { x: controller.x, y: controller.y, z: controller.z, yaw: controller.yaw };
        const speedBefore = driveSpeed(drive);
        const events = stepVehicleController(controller, command, dt, { fuelMetres: 0 });
        const level = source.waterAt(controller)?.level;
        const targetY = level === undefined ? controller.y : level - drive.floatOffset;
        controller.y += Math.max(-1.5 * dt, Math.min(1.5 * dt, targetY - controller.y));
        const proposed = { x: controller.x, y: controller.y, z: controller.z, yaw: controller.yaw };
        const accepted = acceptCityBoatMotion(before, proposed, at =>
          source.readinessAt(at, Math.hypot(drive.halfX, drive.halfZ)).ready
          && boatValidAt(drive, at.x, at.z, at.yaw, at.y));
        if (accepted === before) {
          // An already-invalid authored hull must not become a free
          // land vehicle or pass through docks/map edges. A valid
          // one-step escape is allowed; rejected movement charges no fuel.
          Object.assign(controller, before, { vx: 0, vz: 0, yawRate: 0 });
          if (speedBefore > 0 && boatValidAt(drive, before.x, before.z, before.yaw, before.y))
            drive.pendingImpact = Math.max(drive.pendingImpact, speedBefore);
        } else chargeVehicleControllerFuel(controller,
          Math.hypot(accepted.x - before.x, accepted.z - before.z));
        physics.moveKinematicBody(drive.body,
          { x: controller.x, y: controller.y + drive.halfY, z: controller.z },
          controller.yaw);
        handleVehicleEvents(drive, events);
      } else {
        const events = stepVehicleController(controller, command, dt,
          { flight: flightEnvironment(drive) });
        if (!controller.grounded) drive.spin += dt;
        physics.moveKinematicBody(drive.body,
          { x: controller.x, y: controller.y + drive.halfY, z: controller.z },
          controller.yaw);
        handleVehicleEvents(drive, events);
      }
      if (drive.pendingImpact > 0 && definition.medium !== 'land') {
        applyVehicleControllerImpact(controller, drive.pendingImpact);
        drive.pendingImpact = 0;
      }
    }
    const strandedQuote = () => driving
      ? cityEmergencyFuelQuote(driving.definition, driving.controller.fuel,
        wallet.snapshot().balance, driveSpeed(driving)) : null;
    function buyEmergencyFuel(): boolean {
      const quote = strandedQuote();
      if (!quote || !driving) return false;
      if (quote.price > 0 && !wallet.spend(quote.price)) return false;
      setVehicleControllerFuel(driving.controller, quote.filledTo);
      walletView.update(wallet.snapshot());
      markDirty();
      showNotice(quote.price > 0
        ? 'Emergency fuel added · $' + quote.price
        : 'Emergency fuel added · free');
      return true;
    }

    // --- F147 session state: time, weather, health, wallet, audio. ---
    // Shared session controllers (same as original runtime): the
    // atmosphere clock owns outdoor seconds/weather/thunder, the
    // pause gate owns suspension sources.
    const atmosphereClock = createAtmosphereClock();
    let phase: LightPhase | undefined;
    let dirty = checkpointFellBack || loadedProgress.respawned
      || vehicleFellBack;
    let dirtyVersion = dirty ? 1 : 0;
    const markDirty = () => { dirty = true; dirtyVersion++; };
    const health = createPlayerHealth();
    if (progress && progress.health < 100) health.damage(100 - progress.health);
    const wallet = createWallet(progress?.balance ?? 0, markDirty);
    if(deathSite)applyDeathSettlement(wallet.snapshot().balance,wallet.spend);
    const market=createMarket(wallet.spend,health.heal);
    let deliveries=createDeliveries(poiIndex.deliveries,wallet.credit,ledger.state().deliveries);
    let vehicleJobs=createVehicleJobs(poiIndex.vehicleJobs.filter(j=>!ledger.delivered(j.siteId)),wallet.credit,ledger.state().vehicleJobs.length);
    let emergency=createEmergencyCalls([],wallet.credit,{completed:ledger.state().emergencyCompleted,bestChain:ledger.state().emergencyBestChain});
    let emergencyVehicle:string|null=null;
    const fishing=createFishing(()=>ledger.catchFish());
    let fishingArt:ReturnType<MainScene['addLineFishing']>|null=null;
    let patientArt:ReturnType<MainScene['addResident']>|null=null,patientId:string|null=null;
    cleanups.push(()=>{fishingArt?.dispose();patientArt?.dispose();});
    function syncPoiProgress(){const e=emergency.snapshot();ledger.syncJobs(deliveries.snapshot().completed,e.completed,e.bestChain);}
    function cancelPoiJobs(){deliveries.cancel();vehicleJobs.cancel();emergency.cancel();emergencyVehicle=null;fishing.step(dt,focusPoint(),false);}

    const audio = createAudioSession();
    cleanups.push(audio.dispose);
    let audioSettings: SavedAudio = settings?.audio
      ?? { volume: .65, muted: false, channels: { footsteps: 1, engines: 1, siren: 1, shots: 1 } };
    let currentQuality: QualityTier = settings?.quality ?? options.quality;
    let puddleReflections = settings?.puddleReflections ?? true;
    let wireframe = settings?.wireframe ?? false;
    // Shared settings panel (D-203), mounted by the pause shell below;
    // apply* may run before it exists, so sync goes through the handle.
    let sharedSettings: ReturnType<typeof createSettingsPanel> | null = null;
    const syncSettingsControls = () => sharedSettings?.sync({
      audio: audioSettings, quality: currentQuality,
      puddleReflections, wireframeView: wireframe,
    });
    const applyAudio = (s: SavedAudio) => {
      audioSettings = s;
      audio.setVolume(s.volume); audio.setMuted(s.muted); audio.setChannelVolumes(s.channels);
      syncSettingsControls();
    };
    const applyQuality = (t: QualityTier) => { currentQuality = t; scene.setQualityTier(t); syncSettingsControls(); };
    const applyPuddles = (b: boolean) => { puddleReflections = b; scene.setPuddleReflections(b); syncSettingsControls(); };
    const applyWireframe = (b: boolean) => { wireframe = b; scene.setWireframeView(b); syncSettingsControls(); };
    const unlockAudio = () => audio.unlock();
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    cleanups.push(() => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    });

    const swim = citySwimEnvironment(source,
      (point, supportY) => source.readinessAt(point).ready
        && standing.validate(point, { preferredY: supportY }).ok);
    const newPlayer = (position: PhysicsPose['position'], initialSwimming = false) =>
      createWalkingController(physics, scene.getGroundDirections(), dt, position, {
        initialSwimming,
        isWater: swim.isWater,
        isShore: swim.isShore,
        isReady: swim.isReady,
        swimCenterYAt: point => source.waterLevelAt(point) + .35,
        shoreSupportAt: swim.shoreSupportAt,
        // The standing validator samples ±.6 m around a dry point;
        // an .8 m-only probe can strand a swimmer at a straight bank.
        // Longer probes use swept collision in the shared controller.
        shoreReach: [.8, 1.15, 1.5],
      });
    let player = newPlayer(start), heading = 0, gait: 'idle' | 'walk' | 'run' = 'idle';
    let playerAlive = true;
    // Death/reset respawn with every spawn candidate blocked (parked
    // or traffic car on the spawn): no walker body exists until the
    // fixed-step retry finds a clear stand; focus stays on the spawn.
    let pendingRespawn = false;
    cleanups.push(() => { if (playerAlive) player.dispose(); });
    let residencyCenter = { ...startPoint };
    const bench = createBenchSitting(requireCapability(source, 'benches')
      ? cityBenchSeats(doc, catalog,
        (point, preferredY) => source.supportY(point, preferredY)) : []);
    // F148 shared player knockdown (same controller as original).
    const knockdown = createPlayerKnockdown();
    // Pause state owns input suspension from creation: held or queued
    // inputs during pause/map/clouds never carry into the resume.
    const pauseGate = createPauseGate();
    const isPaused = () => pauseGate.paused;
    const input = createKeyboardInput(window, document, undefined,
      () => disposed || isPaused(),
      () => driving?.definition.kind === 'helicopter');
    cleanups.push(input.dispose);
    let combatInput: ReturnType<typeof createCombatInput> | null = null;
    const controls = touch
      ? createTouchControls(host, () => disposed || isPaused(),
        () => combatInput?.openWheel(), true) : null;
    if (controls) cleanups.push(controls.dispose);
    const touchFullscreen = touch ? createTouchFullscreen(host) : null;
    touchFullscreen?.show(true);
    if (touchFullscreen) cleanups.push(touchFullscreen.dispose);
    // Same camera configuration as the original world: heading orbit
    // (keyboard arrows + touch camera buttons), calibrated lens with
    // close-zoom hold, vehicle-facing while driving/seated.
    const cameraHeading = createCameraHeading();
    const cameraLens = createCameraLens(touch, true);
    let mergedAxes = { horizontal: 0, forward: 0 };

    const focusPoint = (): PhysicsPose['position'] => driving
      ? physics.getPose(driving.body).position
      : bench.pose()?.position
        ?? (playerAlive ? player.getPose().position : spawn);
    let lastSavedPlace: { x: number; z: number; y?: number } =
      { ...startPoint, y: startSupportY };
    // Only a validated standing pose is ever checkpointed — never the
    // car centre, bench centre, swim or fall coordinate.
    let lastSafePlace = { ...lastSavedPlace };
    let captureTimer = 0;
    const captureSafePlace = (stepSeconds: number) => {
      captureTimer -= stepSeconds;
      if (captureTimer > 0) return;
      captureTimer = .25;
      const accept = (point: Point, preferredY: number) => {
        const result = standing.validate(point, { preferredY });
        if (!result.ok || Math.abs(result.y - preferredY) > .6) return false;
        lastSafePlace = { ...result.point, y: result.y };
        return true;
      };
      if (driving) {
        // Checkpoint beside the vehicle on dry support (dock beside a
        // boat, ground beside a landed helicopter), never its centre
        // and never in water.
        const pose = drivePose(driving);
        for (const candidate of cityVehicleExitCandidates(
            driving.definition, driving, pose))
          if (accept(candidate, pose.y)) return;
      } else if (bench.active()) {
        for (const candidate of bench.exitCandidates())
          if (accept(candidate, candidate.y - PLAYER_HALF_EXTENTS.y)) return;
      } else if (playerAlive && !knockdown.active()
        && player.getSnapshot().locomotion !== 'swimming') {
        const pose = player.getPose().position;
        accept(pose, pose.y - PLAYER_HALF_EXTENTS.y);
      }
    };
    let updateProgressWarning: () => void = () => {};
    let disarmReset: () => void = () => {};
    let syncResetEnabled: () => void = () => {};
    const progressSnapshot = (): CityProgress => {
      // Live-capture the occupied placed vehicle so exit/dispose/
      // visibility saves never lose its pose, fuel or damage.
      if (driving) captureVehicle(driving);
      vehicleStateDirty = false;
      syncPoiProgress();
      return {
        version: CITY_PROGRESS_VERSION, cityId: doc.id, revision: doc.revision,
        place: { ...lastSafePlace }, balance: wallet.snapshot().balance,
        health: health.snapshot().current,
        dayOffset: dayOffsetBase + atmosphereClock.seconds,
        updatedAt: Date.now(),
        vehicle: lastVehicle ? { ...lastVehicle } : null,
        poi: ledger.state(),
      };
    };
    saveProgress = async (force = false) => {
      if (!progressStore || !playable || !progressWriter.owned()
          || disposed && !force) return false;
      if (!force && !dirty && !progressWriter.dirty()) return true;
      const version = dirtyVersion;
      const place = { ...lastSafePlace };
      const written = await progressWriter.request(progressSnapshot());
      // Dirty clears only for the confirmed snapshot; changes made
      // while the transaction was in flight stay dirty.
      if (written && dirtyVersion === version) {
        dirty = false; lastSavedPlace = place;
      }
      updateProgressUi();
      return written;
    };
    const onVisibility = () => { if (document.hidden) void saveProgress(true); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onVisibility);
    cleanups.push(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onVisibility);
    });

    // --- HUD, pause dialog, minimap. ---
    const hud = document.createElement('section');
    hud.className = 'custom-map-hud'; hud.setAttribute('aria-label', 'Custom map play');
    const label = document.createElement('span'); label.textContent = doc.name;
    const hint = document.createElement('output'); hint.setAttribute('role', 'status');
    const notice = document.createElement('output');
    notice.className = 'custom-map-notice'; notice.setAttribute('role', 'status'); notice.hidden = true;
    let noticeUntil = 0;
    const showNotice = (text: string) => {
      notice.textContent = text; notice.hidden = false; noticeUntil = atmosphereClock.seconds + 4;
    };
    if (loadedProgress.respawned)
      showNotice('You died — back at the start with full health');
    else if (checkpointFellBack)
      showNotice('Your saved place is no longer safe — back at the start');
    else if (vehicleFellBack)
      showNotice('Your saved vehicle could not be restored there');
    const trafficButton = document.createElement('button');
    trafficButton.type = 'button';
    trafficButton.addEventListener('click', () => setTraffic(!traffic));
    const pauseButton = document.createElement('button');
    pauseButton.type = 'button'; pauseButton.textContent = 'Pause';
    pauseButton.addEventListener('click', () => setPauseOpen(true));
    const back = document.createElement('button');
    back.type = 'button'; back.textContent = exitLabel;
    back.addEventListener('click', () => {
      void saveProgress(true).finally(() => exit());
    });
    // Persistent conflict/deleted banner: the session keeps playing
    // locally, unsaved progress is visibly lost, exit overwrites nothing.
    const progressBanner = document.createElement('div');
    progressBanner.className = 'custom-map-progress-banner';
    progressBanner.setAttribute('role', 'status');
    progressBanner.hidden = true;
    const diagnostics = document.createElement('output');
    diagnostics.id = 'city-play-diagnostics'; diagnostics.hidden = true;
    hud.append(label, hint, trafficButton, pauseButton, back);
    if (inspect) hud.append(diagnostics);
    host.append(hud, notice, progressBanner);
    cleanups.push(() => { hud.remove(); notice.remove(); progressBanner.remove(); });
    updateProgressUi = () => {
      const status = progressStore?.status();
      const banner = status === 'conflicted' || status === 'deleted'
        ? cityProgressWarning(status) : null;
      progressBanner.textContent = banner ?? '';
      progressBanner.hidden = !banner;
      updateProgressWarning();
      syncResetEnabled();
    };
    updateProgressUi();

    const cloud = createCloudTransitionView(host);
    cleanups.push(cloud.dispose);
    // Teleport landings share the checkpoint validator (support level,
    // occupancy, grade) plus an installed-collider gate. The origin
    // neighbourhood stays resident and the body unmoved until the
    // destination is verified, so rollback is exact — including a
    // swimming origin, which has no dry stand to search for.
    const chassisLanding = (point: Point, yaw: number, car: Drive):
        { supportY: number; poseY: number } | null => {
      if (Math.abs(point.x) >= half - 1 || Math.abs(point.z) >= half - 1) return null;
      if (car.definition.medium === 'water') {
        // F146 parity: teleport only within the water level the craft
        // already floats on (reservoir stays off-sea and vice versa),
        // and every footprint sample must share that level.
        const level = source.waterAt(point)?.level;
        if (level === undefined) return null;
        const originPose = drivePose(car);
        const originLevel = source.waterAt(originPose)?.level
          ?? car.controller.y + car.floatOffset;
        if (!cityWaterLevelMatches(originLevel, level)) return null;
        const footprintLevels = cityVehicleFootprintPoints(
          { ...point, yaw }, { x: car.halfX, z: car.halfZ })
          .map(at => source.waterAt(at)?.level);
        if (!footprintLevels.every(at =>
          at !== undefined && cityWaterLevelMatches(level, at))) return null;
        const datum = level - car.floatOffset;
        return boatValidAt(car, point.x, point.z, yaw, datum)
          ? { supportY: datum, poseY: datum + car.halfY } : null;
      }
      if (car.definition.kind === 'helicopter') {
        const samples = cityVehicleFootprintPoints({ ...point, yaw },
          { x: car.halfX, z: car.halfZ })
          .map(at => source.supportY(at));
        const datum = cityLandingHeight(samples);
        return datum === null ? null
          : { supportY: datum, poseY: datum + car.halfY };
      }
      const center = cityDryVehicleSupport(source.layersAt(point));
      if (center === null) return null;
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({
        x: point.x + sx! * car.width / 2 * Math.cos(yaw) + sz! * car.length / 2 * Math.sin(yaw),
        z: point.z - sx! * car.width / 2 * Math.sin(yaw) + sz! * car.length / 2 * Math.cos(yaw),
      }));
      let highest = center, lowest = center;
      for (const corner of corners) {
        const support = cityDryVehicleSupport(source.layersAt(corner), center, .65);
        if (support === null) return null;
        highest = Math.max(highest, support);
        lowest = Math.min(lowest, support);
      }
      if (highest - lowest > 1.1) return null;
      const top = highest + car.halfY * 2;
      if ([point, ...corners].some(at =>
        standing.footprintBlocked(at, .2, highest, top, car.placement.id))) return null;
      return { supportY: center, poseY: highest + car.halfY + .04 };
    };
    const teleportHint = (): string | null => pauseGate.isActive('teleport') ? 'Teleporting…'
      : pendingRespawn ? 'Respawning…'
      : bench.active() ? 'Stand up from the bench to teleport'
      : knockdown.active() ? 'Get up before teleporting'
      // F146 parity: aircraft are excluded from map teleport.
      : driving?.definition.kind === 'helicopter'
        ? 'Land and exit the helicopter to teleport' : null;
    let teleportFrame = 0;
    cleanups.push(() => cancelAnimationFrame(teleportFrame));
    function selectTeleport(click: Point): boolean {
      if (pauseGate.isActive('teleport') || teleportHint()) return false;
      const car = driving;
      const yaw = car ? yawOf(physics.getPose(car.body)) : heading;
      const destination = resolveTeleportPoint(click, point => {
        if (car) {
          const landing = chassisLanding(point, yaw, car);
          if (!landing) return null;
          if (car.definition.medium !== 'land') return 0;
          const surface = source.surfaceAt(point, landing.supportY).kind;
          return { asphalt: 0, concrete: 1, dirt: 4, grass: 10, sand: 14, water: 99 }[surface]
            ?? 4;
        }
        const result = standing.validate(point);
        if (!result.ok) return null;
        const surface = source.surfaceAt(point, result.y).kind;
        return { asphalt: 0, concrete: 0, dirt: 1, sand: 2, grass: 3, water: 99 }[surface]
          ?? 1;
      });
      if (!destination) return false;
      pauseGate.set('teleport', true);
      input.reset(); controls?.reset();
      // The map dialog closes first (modal top layer), then clouds run.
      // A disposed session never starts the delayed transition.
      teleportFrame = requestAnimationFrame(() => {
        if (!disposed) void runTeleport(destination, car, yaw);
      });
      return true;
    }
    async function runTeleport(destination: Point, car: Drive | undefined, yaw: number): Promise<void> {
      const originResidency = { ...residencyCenter };
      const originPose = car ? physics.getPose(car.body).position
        : playerAlive ? player.getPose().position : focusPoint();
      const originSwimming = !car && playerAlive
        && player.getSnapshot().locomotion === 'swimming';
      const originHeading = heading;
      const originCar = car ? { ...drivePose(car),
        vx: car.controller.vx, vz: car.controller.vz,
        yawRate: car.controller.yawRate, speed: car.controller.speed,
        verticalSpeed: car.controller.verticalSpeed,
        grounded: car.controller.grounded } : null;
      type Plan = { point: Point; supportY: number; stand?: PhysicsPose['position']; poseY?: number };
      // Install destination residency next to the origin, refresh the
      // query BVH under the clouds, then validate document + capsule /
      // chassis against the real colliders. Nothing moves yet.
      const attempt = (point: Point): Plan | null => {
        refreshResidency(originResidency, point);
        physics.refreshSceneQueries();
        if (car) {
          const landing = chassisLanding(point, yaw, car);
          if (!landing) return null;
          const at = { x: point.x, y: landing.poseY, z: point.z };
          if (!car.kinematic && !physics.isRoadSpawnClear(at,
            { x: car.halfX, y: car.halfY, z: car.halfZ }, yaw, car.body))
            return null;
          return { point, supportY: landing.supportY, poseY: landing.poseY };
        }
        const result = standing.validate(point);
        if (!result.ok) return null;
        const exclude = playerAlive ? player.physicsBody() : undefined;
        const stand = physics.findCharacterStand(point, PLAYER_HALF_EXTENTS,
          exclude, false, result.y);
        if (!stand || !physics.isCharacterClear(stand, PLAYER_HALF_EXTENTS, exclude))
          return null;
        return { point, supportY: result.y, stand };
      };
      const rollback = () => {
        residencyCenter = originResidency;
        refreshResidency(originResidency);
        physics.refreshSceneQueries();
      };
      let arrived = false;
      let failure: unknown = null;
      try {
        await cloud.run(async () => {
          if (disposed) return;
          const tried: Point[] = [];
          let plan = attempt(destination);
          tried.push(destination);
          for (let retry = 0; !plan && retry < 4; retry++) {
            const nearby = resolveTeleportPoint(destination, point =>
              tried.some(at => Math.hypot(at.x - point.x, at.z - point.z) < 1) ? null
                : car ? (chassisLanding(point, yaw, car) ? 0 : null)
                : (standing.validate(point).ok ? 0 : null), 36);
            if (!nearby) break;
            tried.push(nearby);
            plan = attempt(nearby);
          }
          if (!plan) { rollback(); return; }
          try {
            if (car) {
              if (car.kinematic) {
                physics.teleportKinematicBody(car.body,
                  { x: plan.point.x, y: plan.poseY!, z: plan.point.z }, yaw);
                syncVehicleController(car.controller, {
                  x: plan.point.x, y: plan.poseY! - car.halfY, z: plan.point.z,
                  yaw, vx: 0, vz: 0, yawRate: 0,
                });
                car.controller.speed = 0;
                car.controller.verticalSpeed = 0;
                car.controller.grounded = car.definition.kind === 'helicopter';
              } else {
                physics.teleportDriving(car.body,
                  { x: plan.point.x, y: plan.poseY!, z: plan.point.z }, yaw);
                syncVehicleController(car.controller, {
                  x: plan.point.x, y: plan.poseY! - car.halfY, z: plan.point.z,
                  yaw, vx: 0, vz: 0, yawRate: 0,
                });
              }
              // Checkpoint beside the arrived vehicle on dry support,
              // not its centre; a boat arrival keeps the old checkpoint.
              for (const beside of cityVehicleExitCandidates(car.definition,
                  car, { x: plan.point.x, y: plan.supportY, z: plan.point.z, yaw })) {
                const result = standing.validate(beside, { preferredY: plan.supportY });
                if (result.ok) {
                  lastSafePlace = { ...result.point, y: result.y };
                  break;
                }
              }
            } else {
              if (playerAlive) player.dispose();
              playerAlive = false;
              player = newPlayer(plan.stand!);
              playerAlive = true;
              heading = yaw;
              gait = 'idle';
              fallSpeed = 0;
              previousY = plan.stand!.y;
              lastSafePlace = { ...plan.point, y: plan.supportY };
            }
          } catch (error) {
            // Restore the exact origin pose/mode; residency was never
            // dropped, so the origin colliders are still installed.
            if (!car && !playerAlive) {
              player = newPlayer(originPose, originSwimming);
              playerAlive = true;
              heading = originHeading;
            }
            if (car && originCar) {
              // Exact vehicle rollback: body and controller return to
              // the origin pose/motion, residency was never dropped.
              if (car.kinematic)
                physics.teleportKinematicBody(car.body,
                  { x: originCar.x, y: originCar.y + car.halfY,
                    z: originCar.z }, originCar.yaw);
              else
                physics.teleportDriving(car.body,
                  { x: originCar.x, y: originCar.y + car.halfY,
                    z: originCar.z }, originCar.yaw);
              syncVehicleController(car.controller, originCar);
              car.controller.speed = originCar.speed;
              car.controller.verticalSpeed = originCar.verticalSpeed;
              car.controller.grounded = originCar.grounded;
            }
            rollback();
            throw error;
          }
          arrived = true;
          residencyCenter = { ...plan.point };
          refreshResidency(residencyCenter);
          physics.refreshSceneQueries();
          captureTimer = 0;
          markDirty();
          void saveProgress(true);
          input.reset(); controls?.reset();
        });
      } catch (error) {
        failure = error;
        if (!arrived && !disposed) {
          try { rollback(); } catch { /* origin residency is best-effort here */ }
        }
      } finally {
        pauseGate.set('teleport', false);
        input.reset(); controls?.reset();
        if (!disposed && failure)
          showNotice('Teleport failed — you stayed where you were');
        else if (!disposed && !arrived)
          showNotice('No safe landing there — you stayed where you were');
      }
    }
    const minimap = createMinimap(host, source.bounds, cityMinimapImage(doc, catalog, source,poiLandmarks),
      startPoint, () => { input.reset(); controls?.reset(); },
      poiLandmarks,
      () => !pauseGate.isActive('pause') && !pauseGate.isActive('teleport')
        && !pauseGate.isActive('external') && !pauseGate.isActive('interior') && !pauseGate.isActive('poi-service'),
      { select: selectTeleport, hint: teleportHint });
    pauseGate.set('minimap', () => minimap.isOpen());
    cleanups.push(minimap.dispose);
    const healthView = createHealthView(host);
    healthView.update(health.snapshot());
    cleanups.push(healthView.dispose);
    const walletView = createWalletView(host);
    walletView.update(wallet.snapshot());
    cleanups.push(walletView.dispose);
    // Shared fuel gauge (original HUD); the station dialog stays a
    // POI (F150), stranded recovery is the emergency interaction.
    const fuelView = createFuelView(host, () => {}, () => {});
    let activeInteriorSession:Awaited<ReturnType<typeof createInteriorSession>>|null=null;
    const resetPoiInput=()=>{input.reset();controls?.reset();activeInteriorSession?.resetInput();};
    const poiView=createPoiServiceView(host,resetPoiInput);
    pauseGate.set('poi-service',()=>poiView.isOpen());
    cleanups.push(poiView.dispose);
    const missionView=createDeliveryView(host,()=>{cancelPoiJobs();markDirty();});
    cleanups.push(missionView.dispose);
    const poiSign=document.createElement('span');poiSign.className='city-poi-sign';poiSign.hidden=true;host.append(poiSign);cleanups.push(()=>poiSign.remove());
    let interiorId:string|null=null,interiorHost:HTMLElement|null=null,interiorGeneration=0;
    let interiorPending:Promise<Awaited<ReturnType<typeof createInteriorSession>>|null>|null=null;
    async function closePoiInterior(){
      interiorGeneration++;const pending=interiorPending;interiorPending=null;
      if(poiView.isOpen())poiView.close();
      try{const session=await pending;await session?.dispose();}catch{}finally{
        interiorHost?.remove();interiorHost=null;interiorId=null;activeInteriorSession=null;pauseGate.set('interior',false);resetPoiInput();audio.setPaused(isPaused());
        if(!disposed){healthView.update(health.snapshot());walletView.update(wallet.snapshot());markDirty();void saveProgress(true);}
      }
    }
    disposeInterior=closePoiInterior;
    function openPoiInterior(poi:CityPoi){
      if(interiorId||!poi.room||disposed)return;
      const token=++interiorGeneration;interiorId=poi.id;pauseGate.set('interior',true);resetPoiInput();audio.setPaused(true);
      lastSafePlace={x:poi.entrance.x,z:poi.entrance.z,y:poi.entrance.y};
      const overlay=document.createElement('div');overlay.className='city-poi-interior'+(touch?' touch-game':'');overlay.setAttribute('aria-label','POI interior');host.append(overlay);interiorHost=overlay;
      const leave=document.createElement('button');leave.type='button';leave.className='city-poi-interior__exit';leave.textContent='Exit '+poi.name;leave.addEventListener('click',()=>void closePoiInterior());overlay.append(leave);
      // Same real walking/room/collision session as original interiors;
      // outdoor position is retained and outdoor simulation is paused.
      interiorPending=createInteriorSession({host:overlay,room:poi.room,assets,health,wallet,forceWebGL,quality:currentQuality,touch,
        suspended:()=>disposed||poiView.isOpen()||pauseGate.isActive('external'),paused:()=>disposed||poiView.isOpen()||pauseGate.isActive('external'),
        interactables:[{point:{x:0,z:0},label:'Use '+poi.name,action(){openPoiServices(poi);return '';}}],
        onExit:()=>void closePoiInterior(),onError:error=>{console.warn('City interior error',error);void closePoiInterior();},
        ...(inspect?{inspect:data=>{if(token===interiorGeneration)diagnostics.textContent=JSON.stringify({...data,poiInterior:poi.id});}}:{})
      }).then(async session=>{if(disposed||token!==interiorGeneration){await session.dispose();return null;}activeInteriorSession=session;return session;}).catch(error=>{console.warn('Could not open city interior',error);if(token===interiorGeneration){void closePoiInterior();showNotice('Could not enter — you stayed outside');}return null;});
    }

    cleanups.push(fuelView.dispose);
    const touchPause = touch ? createTouchPause(host, () => setPauseOpen(true)) : null;
    touchPause?.show(true);
    if (touchPause) cleanups.push(touchPause.dispose);

    // --- F148 life: shared controllers over the WorldSource contract. ---
    // Capability gate first: no life system starts on a world that does
    // not declare it, and none reads original coordinates.
    const lifeEnabled = requireCapability(source, 'life');
    const lifeContext = createCityLifeContext(doc, catalog, source);
    let lifeContextCache: { x: number; z: number; at: number;
      value: ReturnType<typeof lifeContext> } | null = null;
    const lifeContextAt = (point: Point) => {
      if (!lifeContextCache
        || Math.hypot(point.x - lifeContextCache.x, point.z - lifeContextCache.z) > 8
        || atmosphereClock.seconds - lifeContextCache.at > .5)
        lifeContextCache = { x: point.x, z: point.z,
          at: atmosphereClock.seconds, value: lifeContext(point) };
      return lifeContextCache.value;
    };
    const residentHalf = { x: RESIDENT_RADIUS, y: RESIDENT_HALF_HEIGHT, z: RESIDENT_RADIUS };
    const markerSites = lifeEnabled
      ? cityActorMarkerSites(doc, catalog,
          (point, nearY) => source.supportY(point, nearY),
          (point, radius, y, ignoreId) =>
            !standing.footprintBlocked(point, radius, y, y + 1.8, ignoreId)) : [];
    // Living human markers route through the shared resident core
    // as authored actors (blocker/hazard, flee, witness, knockdown,
    // combat/touch target, prone body) with their authored GLB as
    // the visual; animal markers stay decorative wildlife. One
    // active-marker ceiling (24) covers both: authored people admit
    // first, animals fill the remaining slots, overflow is static.
    const humanSites = markerSites.filter(site => 'living' in site && site.living);
    const animalSites = markerSites.filter(site => !('living' in site && site.living));
    const markerVisual = (site: (typeof markerSites)[number],
        mode: 'live' | 'static') => {
      const visual = scene.addWildlife(site, mode);
      return {
        move(pose: { x: number; z: number; yaw: number;
            motion: string; seconds: number; footY?: number;
            reaction?: { stage: 'fall' | 'get-up'; progress: number } }) {
          visual.move({ x: pose.x, z: pose.z, y: pose.footY ?? 0,
            yaw: pose.yaw, moving: pose.motion !== 'idle' && !pose.reaction,
            seconds: pose.seconds,
            ...(pose.reaction ? { reaction: pose.reaction } : {}) });
        },
        dispose: () => visual.dispose(),
      };
    };
    const humanSiteById = new Map(humanSites.map(site => [site.id, site]));
    const pedestrians = lifeEnabled ? createPedestrianController({
      lanes: source.lanes().foot,
      supportY: (point, actorY) => source.supportY(point, actorY),
      attach: id => scene.addResident(id),
      authored: humanSites.map(site => ({
        id: site.id,
        points: 'path' in site ? site.path : [],
        speed: site.speed, pause: site.pause,
        ...('yaw' in site && site.yaw !== undefined ? { yaw: site.yaw } : {}),
        attach: () => markerVisual(site, 'live'),
      })),
      // Ejected traffic drivers (F149 takeover): original reserve 2.
      driverReserve: 2,
      authoredCap: 24,
      authoredAdmissionPerSecond: 120,
      authoredStaticAttach: id => markerVisual(humanSiteById.get(id)!, 'static'),
      body(point) {
        const support = source.supportY(point);
        if (support === null) return null;
        const stand = physics.findCharacterStand(point, residentHalf, undefined, false, support);
        if (!stand) return null;
        const body = physics.createResidentBody(stand, RESIDENT_RADIUS, RESIDENT_HALF_HEIGHT);
        let floor = stand.y - RESIDENT_HALF_HEIGHT;
        return {
          token: body,
          move(pose) {
            const prone = pose.reaction !== undefined
              && (pose.reaction.stage === 'get-up' || pose.reaction.progress >= .5);
            floor = pose.footY ?? floor;
            physics.moveResidentBody(body, { x: pose.x,
              y: floor + (prone ? RESIDENT_RADIUS + .08 : RESIDENT_HALF_HEIGHT), z: pose.z }, prone);
          },
          clear(at) {
            const supportYAt = source.supportY(at, floor);
            if (supportYAt === null) return false;
            const next = physics.findCharacterStand(at, residentHalf, body, false, supportYAt);
            if (next) floor = next.y - RESIDENT_HALF_HEIGHT;
            return next !== null;
          },
          touchesPlayer: () => physics.residentTouchesPlayer(body),
          dispose: () => physics.removeBody(body),
        };
      },
    }) : null;
    // Animal markers only; the shared 24 active-marker ceiling is
    // enforced by shrinking this cap by live authored people.
    const markers = lifeEnabled
      ? createWildlife((site, mode) => scene.addWildlife(site, mode),
          scene.prepareWildlife, animalSites,
          Math.min(24, animalSites.length),
          { budgetPerSecond: 120 }) : null;
    const police = lifeEnabled ? createPolice(physics, scene, Math.random, {
      routes: createPoliceRoutes(source.lanes().vehicle, {
        surfaceOk: point => source.supportY(point) !== null && !source.isWater(point),
      }),
      groundY: point => source.supportY(point) ?? 0,
      standOk: point => source.supportY(point) !== null,
      // Layer-relative: officer stands on the level nearest the
      // cruiser deck / his own feet (.25 m city land, raised
      // terrain, bridge deck, underpass), never the original ray.
      standSupport: (point, nearY) => source.supportY(point, nearY),
      standLift: () => 0,
    }) : null;
    const wantedView = police ? createWantedView(host) : null;
    const combat = lifeEnabled ? createCombatSession() : null;
    const canUseCombat = () => !!combat && playerAlive && !driving && !bench.active()
      && !pendingRespawn && !knockdown.active() && !document.hidden
      && player.getSnapshot().locomotion === 'walking'
      && !pauseGate.isActive('pause') && !pauseGate.isActive('minimap')
      && !pauseGate.isActive('teleport') && !pauseGate.isActive('external');
    const combatView = combat ? createCombatView(host,
      slot => combatInput?.choose(slot),
      touch ? () => combatInput?.closeWheel() : undefined) : null;
    const gameCanvas = host.querySelector<HTMLCanvasElement>('canvas');
    if (combat && combatView && gameCanvas)
      combatInput = createCombatInput(gameCanvas, combatView, canUseCombat,
        combat.select, () => { input.reset(); controls?.reset(); }, combat.reload);
    pauseGate.set('combat-wheel', () => combatInput?.wheelOpen() ?? false);
    let lastCombatResident: Readonly<{ id: number }> | null = null;
    const combatCast: Parameters<NonNullable<typeof combat>['step']>[1] = (from, to, knock) => {
      const hit = physics.traceCombat(from, to,
        playerAlive ? player.physicsBody() : undefined, knock);
      if (knock && hit?.resident) lastCombatResident = hit.resident;
      return hit;
    };
    let touchAimLocked = false;
    const stolen = new Set<string>();
    const spatialAudio = (point: { x: number; z: number }) => {
      const at = focusPoint();
      const yaw = driving ? yawOf(physics.getPose(driving.body)) : heading;
      const dx = point.x - at.x, dz = point.z - at.z;
      const distance = Math.hypot(dx, dz);
      return { distance, pan: distance > .01
        ? Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance)) : 0 };
    };
    const theftWitness = (position: PhysicsPose['position']) => {
      if (!police || !playerAlive) return false;
      const playerBody = player.physicsBody();
      const seen = (point: PhysicsPose['position'], body: PhysicsBody) =>
        Math.hypot(point.x - position.x, point.z - position.z) <= 5
        && !physics.traceSight(point, { ...position, y: position.y + .4 }, [body, playerBody]);
      // Lane residents and living authored markers share the one
      // witness registry in the pedestrian core.
      if (pedestrians?.witnesses().some(({ point, body }) => seen(point, body as PhysicsBody)))
        return true;
      const officer = police.officerPoint();
      // Same eligibility as pedestrian witnesses: standing officer
      // (officerPoint is null while down) with clear line of sight.
      return officer !== null && seen(
        { x: officer.x, y: officer.y + .61, z: officer.z },
        // No body handle is exposed; the sight ray itself is the gate.
        playerBody);
    };
    const resetLifeForRespawn = () => {
      police?.reset(); stolen.clear(); knockdown.reset();
      combatInput?.clear(); audio.updateSiren(null);
    };
    cleanups.push(() => {
      pedestrians?.dispose(); markers?.dispose(); police?.dispose();
      combat?.dispose(); combatView?.dispose(); combatInput?.dispose();
      wantedView?.dispose(); audio.updateSiren(null); audio.setIndustrialHum(0);
      for (const key of ['ambience:traffic', 'ambience:waves', 'ambience:seagulls'])
        audio.setLoop(key, null, 0);
      scene.setTrafficSignals([]);
      scene.setPoliceVisuals({ cones: [], cruiser: null, seconds: 0, pulse: null });
    });

    // Pause dialog: Resume / Settings / Exit. Settings write through
    // the coordinator callbacks and apply locally at once.
    const pausePanel = document.createElement('section');
    pausePanel.className = 'custom-map-pause'; pausePanel.hidden = true;
    pausePanel.setAttribute('role', 'dialog'); pausePanel.setAttribute('aria-label', 'Paused');
    const pauseTitle = document.createElement('h2'); pauseTitle.textContent = 'Paused';
    const resumeButton = document.createElement('button');
    resumeButton.type = 'button'; resumeButton.textContent = 'Resume';
    resumeButton.addEventListener('click', () => setPauseOpen(false));
    const settingsButton = document.createElement('button');
    settingsButton.type = 'button'; settingsButton.textContent = 'Settings';
    settingsButton.setAttribute('aria-expanded', 'false');
    const exitButton = document.createElement('button');
    exitButton.type = 'button'; exitButton.textContent = exitLabel;
    exitButton.addEventListener('click', () => {
      void saveProgress(true).finally(() => exit());
    });
    const settingsPanel = document.createElement('div');
    settingsPanel.className = 'custom-map-pause__settings'; settingsPanel.hidden = true;
    settingsButton.addEventListener('click', () => {
      if (!settingsPanel.hidden) disarmReset();
      settingsPanel.hidden = !settingsPanel.hidden;
      settingsButton.setAttribute('aria-expanded', String(!settingsPanel.hidden));
    });
    sharedSettings = createSettingsPanel(document, {
      audio: audioSettings, quality: currentQuality,
      puddleReflections, wireframeView: wireframe,
      onQuality: tier => { applyQuality(tier); settings?.onQuality(tier); },
      onPuddleReflections: enabled => {
        applyPuddles(enabled); settings?.onPuddleReflections(enabled);
      },
      onWireframeView: enabled => {
        applyWireframe(enabled); settings?.onWireframe(enabled);
      },
      onSettings: next => { applyAudio(next); settings?.onSettings(next); },
    });
    settingsPanel.append(sharedSettings.element);
    if (mode === 'menu') {
      const progressWarning = document.createElement('p');
      progressWarning.className = 'custom-map-pause__progress-warning';
      progressWarning.setAttribute('role', 'status');
      progressWarning.hidden = true;
      sharedSettings.slot.append(progressWarning);
      updateProgressWarning = () => {
        const warning = progressStore
          ? cityProgressWarning(progressStore.status())
          : 'Progress saving is off for this session.';
        progressWarning.textContent = warning ?? '';
        progressWarning.hidden = !warning;
      };
      updateProgressWarning();
      if (progressStore) {
        const resetButton = document.createElement('button');
        resetButton.type = 'button'; resetButton.textContent = 'Reset progress';
        const cancelReset = document.createElement('button');
        cancelReset.type = 'button'; cancelReset.textContent = 'Cancel reset';
        cancelReset.hidden = true;
        let armed = false;
        syncResetEnabled = () => {
          const status = progressStore.status();
          resetButton.disabled = !progressWriter.owned()
            || status === 'conflicted' || status === 'deleted';
          if (resetButton.disabled) disarmReset();
        };
        disarmReset = () => {
          armed = false;
          resetButton.textContent = 'Reset progress';
          cancelReset.hidden = true;
        };
        cancelReset.addEventListener('click', disarmReset);
        resetButton.addEventListener('click', () => {
          if (!armed) {
            armed = true;
            resetButton.textContent = 'Really reset progress?';
            cancelReset.hidden = false;
            return;
          }
          disarmReset();
          // Fresh state applies only if the stored progress was really
          // deleted; on storage failure nothing changes and no success
          // is reported.
          void (async () => {
          const reset = await progressWriter.reset({
            version: CITY_PROGRESS_VERSION, cityId: doc.id, revision: doc.revision,
            place: { ...spawnPoint, y: spawnSupportY }, balance: 0, health: 100,
            dayOffset: CITY_PROGRESS_FRESH_DAY_OFFSET, updatedAt: Date.now(),
            vehicle: null, poi:freshCityPoiProgress(),
          }, () => {
            wallet.spend(wallet.snapshot().balance);
            health.heal(100);
            healthView.update(health.snapshot()); walletView.update(wallet.snapshot());
            dayOffsetBase = CITY_PROGRESS_FRESH_DAY_OFFSET - atmosphereClock.seconds;
            scene.setDayNightOffset(CITY_PROGRESS_FRESH_DAY_OFFSET);
            respawnAtSpawn();
            // After respawn (leaveVehicle captures): reset forgets the
            // remembered vehicle; it returns authored on next load.
            clearVehicleHome();ledger.reset();cancelPoiJobs();
            deliveries=createDeliveries(poiIndex.deliveries,wallet.credit);vehicleJobs=createVehicleJobs(poiIndex.vehicleJobs,wallet.credit);emergency=createEmergencyCalls([],wallet.credit);
            objectKey='';refreshResidency(residencyCenter);
            vehicleStateDirty = false;
            dirty = false;
          });
          updateProgressWarning();
          if (!reset) {
            showNotice(progressStore.status() === 'conflicted'
              || progressStore.status() === 'deleted'
              ? cityProgressWarning(progressStore.status())!
              : 'Progress could not be reset — storage unavailable. Nothing was changed.');
            updateProgressUi();
            return;
          }
          showNotice('Progress reset');
          })();
        });
        sharedSettings.slot.append(resetButton, cancelReset);
        syncResetEnabled();
      }
    }
    // F149: ownership/purchase/rental/garage need F150 POIs. Say so in
    // the pause menu instead of silently lacking the original sites.
    const ownershipNote = document.createElement('p');
    ownershipNote.className = 'custom-map-pause__note';
    ownershipNote.hidden = poiIndex.sites.some(p=>['dealer','marina','workshop'].includes(p.role));
    ownershipNote.textContent = 'This map has no validated vehicle service POI. Add a dealership, marina or workshop in the editor.';
    pausePanel.append(pauseTitle, resumeButton, settingsButton, settingsPanel,
      ownershipNote, exitButton);
    host.append(pausePanel);
    cleanups.push(() => pausePanel.remove());
    function setPauseOpen(open: boolean) {
      if (pauseGate.isActive('pause') === open || open && pauseGate.isActive('teleport')) return;
      pauseGate.set('pause', open);
      pausePanel.hidden = !open;
      // Release on opening AND closing: nothing held or queued in the
      // modal (or before it) moves the player after resume.
      input.reset(); controls?.reset();
      if (!open) disarmReset();
      if (open) {
        syncSettingsControls(); updateProgressWarning();
        resumeButton.focus();
      }
      audio.setPaused(isPaused());
      if (!open) void saveProgress(true);
    }
    const keys = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const inField = !!target?.closest?.('input, textarea, select, [contenteditable]');
      if (event.key === 'Escape') {
        if(poiView.isOpen())return;
        if(interiorId){event.preventDefault();event.stopImmediatePropagation();void closePoiInterior();return;}
        if (minimap.isOpen() || pauseGate.isActive('teleport')) return; // map closes itself; clouds own input
        event.preventDefault(); event.stopImmediatePropagation();
        setPauseOpen(!pauseGate.isActive('pause'));
      } else if (event.code === 'KeyV' && !inField && !isPaused()) {
        event.preventDefault();
        applyWireframe(!wireframe); settings?.onWireframe(wireframe);
      }
    };
    window.addEventListener('keydown', keys, true);
    cleanups.push(() => window.removeEventListener('keydown', keys, true));
    setTraffic(doc.settings.traffic);
    // Keep the F075 traffic-arrow and collision diagnostics on the only
    // remaining custom-map play route, using the actual v2 lane graph.
    const debug = createDebugOverlay(host, scene.setDebugVisibility);
    if (touch) debug.mountTouchLauncher();
    debug.addOption('Traffic arrows (cyan lanes / amber turns / pink turnarounds)', enabled => {
      if (!enabled) { scene.setTrafficArrows(null); return; }
      const graph = cityLaneGraph(doc), lanes = new Map(graph.lanes.map(lane => [lane.id, lane]));
      const paths: ArrowPath[] = graph.lanes.map(lane => ({ kind: 'lane', points: lane.points }));
      for (const turn of graph.turns) paths.push({ kind: lanes.get(turn.from)?.edgeId === lanes.get(turn.to)?.edgeId ? 'around' : 'turn', points: turn.points });
      scene.setTrafficArrows(buildArrowGeometry(paths, surfaceY));
    });
    cleanups.push(debug.dispose);

    const candidateDrive = (): { drive: Drive; distance: number } | undefined => {
      if (driving || bench.active() || !playerAlive || knockdown.active()) return undefined;
      const p = player.getPose().position;
      const swimming = player.getSnapshot().locomotion === 'swimming';
      let closest = Infinity, best: Drive | undefined;
      for (const drive of drives.values()) {
        if(ledger.stockLocked(drive.placement.id,drive.placement.assetId))continue;
        const pose = drivePose(drive);
        const d = Math.hypot(p.x - pose.x, p.z - pose.z);
        if (d >= closest) continue;
        const nearBoardSpot = drive.definition.medium === 'water'
          && cityVehicleExitCandidates(drive.definition, drive, pose)
            .some(spot => Math.hypot(p.x - spot.x, p.z - spot.z) < 1.4);
        if (!canEnterCityVehicle(drive.definition, {
          distance: d, swimming, nearBoardSpot,
          speed: driveSpeed(drive), grounded: drive.controller.grounded,
          exploded: drive.controller.damage.exploded,
          vehicleInWater: source.waterAt(pose) !== null
            && cityDryVehicleSupport(source.layersAt(pose), pose.y - .04, .65) === null,
        })) continue;
        const target = cityVehicleReachTarget(p.y, pose, drive.halfY);
        // Ray ends inside the physical hull, even for a low jet ski.
        // Vertical reach and any intervening dock/wall still gate boarding.
        if (!target || !physics.canReachBody(p, target, drive.body)) continue;
        closest = d; best = drive;
      }
      return best ? { drive: best, distance: closest } : undefined;
    };
    const benchCandidate = () => {
      if (driving || bench.active() || !playerAlive || knockdown.active()
        || player.getSnapshot().locomotion === 'swimming') return null;
      const at = player.getPose().position;
      const candidate = bench.nearby(at);
      return candidate && cityBenchLineOfSight(solidIndex, at, candidate.seat)
        ? candidate : null;
    };
    // --- F149 traffic takeover (original F051 parity). ---
    // Only stopped ordinary variants 0-2 (shared policy); service
    // variants and the police cruiser are never takeover targets.
    // The kinematic traffic body converts in place to the driving
    // chassis, the traffic art and identity transfer without a
    // duplicate, the seated driver art is replaced by the ejected
    // pedestrian (shared core) and then the player seat art.
    let takeoverDenied: string | null = null;
    const takeoverCandidate = () => {
      if (driving || bench.active() || !playerAlive || knockdown.active()
        || !traffic || !pedestrians
        || player.getSnapshot().locomotion === 'swimming') return undefined;
      const position = player.getPose().position;
      let best: { car: ReturnType<CityTraffic['snapshot']>[number];
        distance: number } | undefined;
      for (const car of traffic.snapshot()) {
        const item = trafficArt.get(car.id);
        if (!item) continue;
        const distance = Math.hypot(car.x - position.x, car.z - position.z);
        if (best && distance >= best.distance) continue;
        const centreY = physics.getPose(item.body).position.y;
        if (!takeoverEligible({
          variant: car.variant, speed: car.speed, yawRate: 0, distance,
          heightDelta: centreY - position.y,
          reachable: physics.canReachBody(position,
            { x: car.x, y: position.y, z: car.z }, item.body),
        })) continue;
        best = { car, distance };
      }
      return best;
    };
    function tryTakeover(): boolean {
      const candidate = takeoverCandidate();
      if (!candidate || !traffic || !pedestrians) return false;
      const { car } = candidate;
      const adoptedCount = [...drives.values()]
        .filter(drive => drive.adopted).length;
      if (adoptedCount >= TAKEOVER_MAX_ADOPTED
        || !pedestrians.canEjectDriver()) {
        takeoverDenied = car.id;
        return true;
      }
      const fleet = TRAFFIC_VEHICLES[car.variant]!;
      const definition = vehicleDefinitionFor(fleet.id)!;
      const width = fleet.size[0] * .84, height = fleet.size[1] * .84;
      const length = fleet.size[2] * .84;
      const pose = { x: car.x, y: car.y, z: car.z, yaw: car.yaw };
      const sideSpots = cityVehicleExitCandidates(
        definition, { width, height, length }, pose).slice(0, 2);
      const position = player.getPose().position;
      // Driver door first; a blocked door may use the other side,
      // never water/nose/tail (original rule).
      for (const spot of sideSpots) {
        const support = cityDryVehicleSupport(source.layersAt(spot), car.y, 1.15);
        if (support === null
          || !source.readinessAt(spot, RESIDENT_RADIUS + .15).ready
          || !physics.findCharacterStand(spot, residentHalf,
            undefined, false, support)) continue;
        const seat = TRAFFIC_DRIVER_SEATS[car.variant]
          ?? TRAFFIC_DRIVER_SEATS[0]!;
        const driver = pedestrians.prepareDriver(spot, pose, {
          x: car.x + (spot.x - car.x) * .34,
          z: car.z + (spot.z - car.z) * .34,
          footY: car.y + seat.footY,
        }, support);
        if (!driver) continue;
        const witnessed = theftWitness(position);
        const transferred = traffic.takeOver(car.id);
        const item = trafficArt.get(car.id);
        if (!transferred || !item) {
          driver.dispose();
          takeoverDenied = car.id;
          return true;
        }
        trafficArt.delete(car.id);
        item.driver.dispose();
        physics.convertToDrivingBody(item.body, definition.massKg);
        physics.setDrivingVelocity(item.body, { vx: 0, vz: 0, yawRate: 0 });
        const placement: Placement = {
          id: 'adopted:' + car.id, assetId: definition.catalogId!,
          point: { x: car.x, z: car.z }, yaw: car.yaw, scale: .84,
          origin: 'manual', parcelId: null, role: 'traffic-adopted',
        };
        const drive: Drive = {
          id: 'traffic:city-play:' + car.id, placement, definition,
          body: item.body, art: item.art, artOffset: { dx: 0, dz: 0 },
          halfX: item.halfWidth, halfY: item.halfY, halfZ: item.halfLength,
          width, height, length, scale: [.84, .84, .84],
          controller: createVehicleController(definition,
            { x: car.x, y: car.y, z: car.z, yaw: car.yaw },
            { wheelbase: fleet.size[2] * .84 * .58,
              track: fleet.size[0] * .84 * .82 }),
          kinematic: false, spin: 0, floatOffset: 0,
          pendingImpact: 0, wreckExpired: false,
          adopted: { unlockStep: physics.getStepCount()
            + Math.ceil(DRIVER_PULL_SECONDS / dt) },
        };
        drives.set(placement.id, drive);
        driver.start();
        player.dispose(); playerAlive = false;
        driving = drive; gait = 'idle'; input.reset(); controls?.reset();
        drivingDriver = scene.addResident('city-driver:' + placement.id);
        takeoverDenied = null;
        if (witnessed) police?.wanted.report('witnessed-theft', position);
        audio.play('carDoorClosing', .4);
        if (definition.engineId) audio.startPlayerEngine(definition.engineId);
        return true;
      }
      takeoverDenied = car.id;
      return true;
    }
    function tryStandFromBench(): boolean {
      for (const at of bench.exitCandidates()) {
        const stand = physics.findCharacterStand(at, PLAYER_HALF_EXTENTS, undefined, true,
          surfaceY(at, at.y - PLAYER_HALF_EXTENTS.y) ?? undefined);
        if (stand && physics.isCharacterClear(stand, PLAYER_HALF_EXTENTS)) {
          bench.stand(stand);
          return true;
        }
      }
      return false;
    }
    function leaveVehicle(): void {
      if (!driving) return;
      const drive = driving;
      captureVehicle(drive);
      if (vehicleStateDirty) markDirty();
      if (!drive.kinematic) physics.setDrivingActive(drive.body, false);
      else {
        drive.controller.vx = 0; drive.controller.vz = 0;
        drive.controller.yawRate = 0; drive.controller.speed = 0;
      }
      audio.stopPlayerEngine();
      audio.updateCraft(null, dt);
      drivingDriver?.dispose();
      drivingDriver = undefined;
      driving = undefined;
      if (drive.wreckExpired) despawnDrive(drive);
    }
    function completeRespawn(found: { stand: PhysicsPose['position'];
        supportY: number }): void {
      player = newPlayer(found.stand);
      playerAlive = true;
      pendingRespawn = false;
      heading = 0; gait = 'idle'; knockdown.reset();
      fallSpeed = 0; previousY = found.stand.y;
      lastSafePlace = { x: found.stand.x, z: found.stand.z, y: found.supportY };
      input.reset(); controls?.reset();
    }
    function respawnAtSpawn(kind:'death'|'arrest'|'reset'='reset'): void {
      // Death, arrest and progress reset all land here: wanted, the
      // response unit, stolen set and knockdown never survive respawn.
      resetLifeForRespawn();cancelPoiJobs();
      const facility=kind==='reset'?undefined:poiIndex.sites.find(p=>p.role===(kind==='death'?'hospital':'police'));
      respawnTarget=facility?.entrance??{...spawnPoint,y:spawnSupportY};
      lastSafePlace={...respawnTarget};
      leaveVehicle();
      // Standing, driving, seated or mid-transition: no stale bench
      // phase or walker body survives the respawn. The old body goes
      // first so it cannot block its own spawn stand search.
      bench.reset();
      if (playerAlive) player.dispose();
      playerAlive = false;
      residencyCenter = {...respawnTarget};
      refreshResidency(residencyCenter);physics.refreshSceneQueries();
      let found=spawnStand();
      if(!found&&facility){respawnTarget={...spawnPoint,y:spawnSupportY};residencyCenter={...spawnPoint};refreshResidency(residencyCenter);physics.refreshSceneQueries();found=spawnStand();}
      if (found) completeRespawn(found);
      else {
        // Every candidate blocked (car on the spawn): stay bodiless
        // with focus on the spawn and retry each fixed step after
        // traffic/physics moved, instead of spawning inside the car.
        pendingRespawn = true;
        heading = 0; gait = 'idle';
        fallSpeed = 0; previousY = spawn.y;
        input.reset(); controls?.reset();
      }
    }
    /** Fixed-step retry for a pending respawn; true once respawned. */
    function retryPendingRespawn(): boolean {
      if (!pendingRespawn) return false;
      const found = spawnStand();
      if (!found) return false;
      completeRespawn(found);
      return true;
    }
    let healthCooldown = 0;
    function applyDamage(cost: number, force = false): void {
      if (cost <= 0 || healthCooldown > 0 && !force) return;
      const lost = health.damage(cost);
      if (lost <= 0) return;
      healthCooldown = .65;
      audio.playPlayerHurt(lost);
      healthView.update(health.snapshot());
      markDirty();
      if (health.snapshot().current <= 0) {
        health.heal(100);
        healthView.update(health.snapshot());
        const hospital=poiIndex.sites.some(p=>p.role==='hospital');
        if(hospital)applyDeathSettlement(wallet.snapshot().balance,wallet.spend);
        respawnAtSpawn('death');
        showNotice(hospital?'You died — released from hospital':'You died — back at the start');
        void saveProgress(true);
      }
    }
    let arrestSettling = false;
    function settleArrest(): void {
      if (!police || arrestSettling || !police.snapshot().arrest.arrested) return;
      arrestSettling = true;
      try {
        const stars = police.snapshot().stars;
        const fine = applyArrestSettlement(wallet.snapshot().balance, stars,
          amount => wallet.spend(amount));
        // Two game hours of processing: a 480 s day makes one game
        // hour 20 s, so the city clock advances 40 s. Health is not
        // healed (that is the death/hospital path, F150 roles aside).
        dayOffsetBase += 40;
        scene.setDayNightOffset(dayOffsetBase + atmosphereClock.seconds);
        walletView.update(wallet.snapshot());
        markDirty();
        respawnAtSpawn('arrest');
        showNotice(fine > 0
          ? 'Released after arrest. Fine $' + fine + '.'
          : 'Released after arrest.');
        void saveProgress(true);
      } finally { arrestSettling = false; }
    }
    const nearPoi=()=>{
      if(driving||!playerAlive||pendingRespawn||bench.active()||knockdown.active()||player.getSnapshot().locomotion==='swimming')return undefined;
      const p=player.getPose().position,poi=poiIndex.nearby(p);
      return poi&&cityBenchLineOfSight(solidIndex,p,{id:'',x:poi.entrance.x,z:poi.entrance.z})?poi:undefined;
    };
    function activeService(){
      if(!driving||driveSpeed(driving)>.85||Math.abs(driving.controller.yawRate)>.35||driving.controller.damage.exploded)return undefined;
      const at=physics.getPose(driving.body).position;
      const right=ledger.right(driving.placement.id,driving.placement.assetId),owner=poiIndex.inventoryOwner.get(driving.placement.id);
      if(right?.kind==='rented'&&owner&&right.siteId===owner.id&&Math.abs(drivePose(driving).y-placementPose(driving.placement).y)<1.1&&Math.hypot(at.x-driving.placement.point.x,at.z-driving.placement.point.z)<4)return owner;
      if(driving.definition.medium==='water')return poiIndex.sites.find(p=>p.role==='marina'&&p.fishing&&Math.hypot(p.fishing.water.x-at.x,p.fishing.water.z-at.z)<=9&&Math.abs((p.fishing.waterY??0)-source.waterLevelAt(at))<.2);
      return (driving.definition.fuelTankLitres>0?poiIndex.services(at,'fuel'):undefined)??poiIndex.services(at,'workshop');
    }
    function storeHere(poi:CityPoi):string {
      const car=driving;if(!car||car.definition.medium!=='land'||ledger.right(car.placement.id,car.placement.assetId)?.kind!=='owned'||activeService()?.id!==poi.id)return 'Bring your owned vehicle here and stop.';
      if(ledger.garage())return 'Garage slot is occupied.';
      const pose=drivePose(car);const saved={placementId:car.placement.id,x:pose.x,z:pose.z,y:pose.y,yaw:pose.yaw,fuel:car.controller.fuel,integrity:car.controller.damage.integrity};
      action('exit');if(driving)return 'No safe room to exit here.';
      if(!ledger.store(poi.id,car.placement.assetId,saved))return 'Only owned land vehicles can be stored.';
      car.art.dispose();physics.removeBody(car.body);drives.delete(car.placement.id);clearVehicleHome(car.placement.id);objectKey='';refreshResidency(residencyCenter);physics.refreshSceneQueries();return 'Vehicle stored in garage.';
    }
    function retrieveHere(poi:CityPoi):string {
      const stored=ledger.garage();if(!stored||stored.siteId!==poi.id||!poi.bay||driving)return 'No vehicle or safe garage bay here.';
      const placement=doc.placements.find(p=>p.id===stored.vehicle.placementId&&p.assetId===stored.assetId);if(!placement)return 'The stored vehicle is no longer in this map.';
      const def=vehicleDefinitionFor(placement.assetId);if(!def)return 'Vehicle unavailable.';
      const {entry,scale}=placementPose(placement);const size={width:entry.dimensions[0]*scale[0],height:entry.dimensions[1]*scale[1],length:entry.dimensions[2]*scale[2]};
      const h=cityVehicleHalfExtents(def,size),at={...poi.bay,y:poi.bay.y+h.y+.04};
      if(!source.readinessAt(at,Math.hypot(h.x,h.z)).ready||!physics.isRoadSpawnClear(at,h,stored.vehicle.yaw))return 'Garage bay is occupied — wait until clear.';
      if(!ledger.retrieve(poi.id))return 'Garage slot unavailable.';
      lastVehicle={...stored.vehicle,x:poi.bay.x,z:poi.bay.z,y:poi.bay.y};vehicleHome={...lastVehicle,datumY:poi.bay.y};vehicleStateDirty=true;objectKey='';refreshResidency(residencyCenter);physics.refreshSceneQueries();return 'Vehicle retrieved.';
    }
    function returnRentalHere(poi:CityPoi):string{
      const car=driving;if(!car||activeService()?.id!==poi.id||ledger.right(car.placement.id,car.placement.assetId)?.kind!=='rented')return 'Return the rented vehicle to its berth and stop.';
      const home=placementPose(car.placement);const at={...car.placement.point,y:home.y+car.halfY+(car.kinematic?0:.04)};const half={x:car.halfX,y:car.halfY,z:car.halfZ};
      if(car.kinematic?!physics.isAircraftClear(car.body,at,half,car.placement.yaw):!physics.isRoadSpawnClear(at,half,car.placement.yaw,car.body))return 'Berth is blocked.';
      action('exit');if(driving)return 'No safe exit beside this berth.';
      if(!ledger.returnRental(car.placement.id,car.placement.assetId,poi.id))return 'Rental unavailable.';
      car.art.dispose();physics.removeBody(car.body);drives.delete(car.placement.id);clearVehicleHome(car.placement.id);objectKey='';refreshResidency(residencyCenter);physics.refreshSceneQueries();return 'Rental returned.';
    }
    function openPoiServices(poi:CityPoi){
      const choices=():PoiChoice[]=>{
        const out:PoiChoice[]=[];const car=driving;const cash=wallet.snapshot().balance;
        if(poi.role==='shop'||poi.role==='market')for(const item of MARKET_ITEMS.slice(0,poi.role==='shop'?3:6))out.push({label:`Buy ${item.name} · $${item.price}`,disabled:cash<item.price||health.snapshot().current>=health.snapshot().max,action:()=>{const result=market.buy(item.id,health.snapshot());healthView.update(health.snapshot());return result.ok?`${item.name}: +${result.healed} HP`:'Unavailable: '+result.reason;}});
        if(poi.role==='hospital')out.push({label:'Treatment · $'+Math.ceil((health.snapshot().max-health.snapshot().current)/2),disabled:health.snapshot().current===health.snapshot().max,action:()=>{const h=health.snapshot(),r=applyTreatment(h.current,h.max,wallet.spend);if(r.ok){health.heal(r.healed);healthView.update(health.snapshot());markDirty();return 'Treatment complete.';}return r.reason==='full'?'Already healthy.':'Not enough cash.';}});
        if(poi.role==='motel'){
          if(!ledger.motelOwned(poi.id))out.push({label:`Buy safehouse · $${MOTEL_PRICE}`,disabled:cash<MOTEL_PRICE,action:()=>ledger.buyMotel(poi.id)?'Safehouse purchased.':'Not enough cash.'});
          else out.push({label:'Sleep / save checkpoint',action:()=>{const advance=sleepAdvance(dayOffsetBase+atmosphereClock.seconds);dayOffsetBase+=advance.seconds;scene.setDayNightOffset(dayOffsetBase+atmosphereClock.seconds);health.heal(100);lastSafePlace={...poi.entrance};markDirty();void saveProgress(true);return advance.kind==='night'?'Rested until dawn. Checkpoint saved.':'Rested. Checkpoint saved.';}});
        }
        if((poi.role==='fuel'||poi.role==='marina')&&car&&activeService()?.id===poi.id&&car.definition.fuelTankLitres>0){const quote=quoteFuel(car.controller.fuel,cash);out.push({label:quote?`Refuel to ${Math.round(quote.filledTo*100)}% · $${quote.price}`:'Tank full / no fuel offer',disabled:!quote,action:()=>{if(!quote||driving!==car||activeService()?.id!==poi.id)return 'Vehicle unavailable.';const next=confirmFuel(car.controller.fuel,wallet.snapshot().balance,quote,wallet.spend);if(next===null)return 'Offer changed.';setVehicleControllerFuel(car.controller,next);captureVehicle(car);markDirty();return 'Refuel complete.';}});}
        if(poi.role==='workshop'){
          if(car&&activeService()?.id===poi.id){out.push({label:`Repair · $${SERVICE_PRICES.repair}`,disabled:car.controller.damage.integrity>=1||cash<SERVICE_PRICES.repair||car.controller.damage.exploded,action:()=>{if(driving!==car||!payRepair(car.controller.damage,wallet.spend,()=>repairVehicleController(car.controller)))return 'Repair unavailable.';captureVehicle(car);markDirty();return 'Vehicle repaired.';}});
            out.push({label:'Store owned vehicle',disabled:!!ledger.garage()||ledger.right(car.placement.id,car.placement.assetId)?.kind!=='owned'||car.definition.medium!=='land',action:()=>storeHere(poi)});}
          const slot=ledger.garage();if(slot?.siteId===poi.id)out.push({label:'Retrieve stored vehicle',disabled:!!car||!poi.bay,action:()=>retrieveHere(poi)});
        }
        if(poi.role==='dealer'||poi.role==='marina'){
          if(car&&activeService()?.id===poi.id)out.push({label:'Return rental',disabled:ledger.right(car.placement.id,car.placement.assetId)?.kind!=='rented',action:()=>returnRentalHere(poi)});
          if(!car)for(const id of poi.inventory){if(poiIndex.inventoryOwner.get(id)?.id!==poi.id)continue;const stock=doc.placements.find(p=>p.id===id);if(!stock||!drives.has(id))continue;
            const right=ledger.right(id,stock.assetId);if(right){out.push({label:`${objectEntry(catalog,stock.assetId)?.label??stock.assetId} · ${right.kind}`,disabled:true,action:()=>''});continue;}
            for(const kind of ['owned','rented'] as const){const price=ledger.price(stock.assetId,kind);if(price===null)continue;out.push({label:`${kind==='owned'?'Buy':'Rent'} ${objectEntry(catalog,stock.assetId)?.label??stock.assetId} · $${price}`,disabled:cash<price,action:()=>ledger.acquire(id,stock.assetId,poi.id,kind)?'Vehicle ready at its berth.':'Offer unavailable.'});}
          }
        }
        if(!out.length)out.push({label:poi.role==='bus-stop'?'Bus stop (routing not yet available)':poi.role==='police'?'Public police reception':'No eligible service here',disabled:true,action:()=>''});
        return out;
      };
      poiView.open(poi.name,()=>`Cash $${wallet.snapshot().balance} · Health ${health.snapshot().current}%`,()=>choices().map(choice=>({...choice,action:()=>{const feedback=choice.action();walletView.update(wallet.snapshot());healthView.update(health.snapshot());activeInteriorSession?.refreshHud();return feedback;}}))); 
    }
    function nearDelivery(){
      if(!playerAlive||driving||pendingRespawn)return null;const p=player.getPose().position,objective=deliveries.nearby(p);
      if(!objective)return null;const y=(objective.stop as Partial<PoiPosition>).y??source.supportY(objective.stop,p.y-.9);return y!==null&&Math.abs(y-(p.y-.9))<=.9&&cityBenchLineOfSight(solidIndex,p,{id:'',x:objective.stop.x,z:objective.stop.z})?objective:null;
    }
    function nearVehicleOffer(){
      if(!playerAlive||driving||vehicleJobs.active()||emergency.objective()||deliveries.objective()?.kind==='dropoff')return null;
      const p=player.getPose().position,job=vehicleJobs.nearest(p,j=>!ledger.delivered(j.siteId)&&drives.has(j.siteId));return job&&Math.hypot(job.offer.x-p.x,job.offer.z-p.z)<=2.45?job:null;
    }
    function nearFishing(){if(!playerAlive||driving||bench.active()||pendingRespawn||player.getSnapshot().locomotion==='swimming')return undefined;const p=player.getPose().position;return poiIndex.fishing.find(f=>Math.hypot(p.x-f.stand.x,p.z-f.stand.z)<=1.15&&Math.abs((source.supportY(f.stand,p.y-.9)??999)-(p.y-.9))<.8);}
    function currentPoiHint():string|null{
      if(fishing.state())return fishingPrompts[fishing.state()!.stage];
      if(driving){const p=drivePose(driving);if(emergencyVehicle===driving.placement.id&&emergency.atObjective(p,driveSpeed(driving)))return emergency.objective()?.kind==='emergency-pickup'?'Load patient':'Handover patient';
        if(vehicleJobs.canHandover(driving.body.id,p,driveSpeed(driving),driving.controller.yawRate))return 'Deliver vehicle';
        const service=activeService();return service?service.name+' · Shift+E exit':null;}
      if(bench.active()||!playerAlive||pendingRespawn||knockdown.active()||player.getSnapshot().locomotion==='swimming')return null;
      if(nearDelivery()&&!vehicleJobs.active()&&!emergency.objective())return deliveries.objective()?.kind==='pickup'?'Pick up delivery':'Deliver parcel';
      if(nearVehicleOffer())return 'Accept vehicle delivery';
      const f=nearFishing();if(f)return 'Cast fishing line';
      const poi=nearPoi();return poi?(poi.room?'Enter ':'Use ')+poi.name:null;
    }
    function handlePoiAction():boolean{
      if(driving){const car=driving,p=drivePose(car);
        if(emergencyVehicle===car.placement.id&&emergency.atObjective(p,driveSpeed(car))){const stop=emergency.objective()?.stop;const y=stop&&((stop as Partial<PoiPosition>).y??source.supportY(stop,p.y));if(y===null||y===undefined||Math.abs(y-p.y)>1.1)return false;const result=emergency.interact(p,driveSpeed(car));if(result){markDirty();showNotice(result==='loaded'?'Patient loaded':'Patient delivered');return true;}}
        if(vehicleJobs.canHandover(car.body.id,p,driveSpeed(car),car.controller.yawRate)){const drop=vehicleJobs.active()?.job.dropoff as Partial<PoiPosition>|undefined;if(drop?.y!==undefined&&Math.abs(drop.y-p.y)>1.1)return false;action('exit');if(driving){showNotice('No safe handover exit');return true;}if(vehicleJobs.handover(car.body.id,p)){ledger.deliver(car.placement.id);despawnDrive(car);objectKey='';refreshResidency(residencyCenter);showNotice('Vehicle delivered');}return true;}
        const service=activeService();if(service){openPoiServices(service);return true;}return false;
      }
      if(!playerAlive||pendingRespawn||bench.active()||player.getSnapshot().locomotion==='swimming')return false;
      const p=player.getPose().position;
      if(fishing.state()||nearFishing()){fishing.interact(nearFishing(),p,p.y);return true;}
      const delivery=nearDelivery();if(delivery&&!vehicleJobs.active()&&!emergency.objective()){deliveries.interact(p);markDirty();return true;}
      const job=nearVehicleOffer();if(job&&vehicleJobs.accept(job,p)){showNotice(job.title+' accepted');return true;}
      const poi=nearPoi();if(!poi)return false;
      if(poi.room)openPoiInterior(poi);else openPoiServices(poi);return true;
    }
    const action = (command: 'interact' | 'exit' = 'interact') => {
      if (knockdown.active()) return;
      if(command==='interact'&&!input.getSnapshot().sprint&&handlePoiAction())return;
      if (bench.active()) {
        if (bench.phase() === 'seated') tryStandFromBench();
        return;
      }
      if (driving) {
        const drive = driving;
        if (drive.adopted
          && physics.getStepCount() < drive.adopted.unlockStep) return;
        // Stranded on reserve: interact buys the emergency minimum,
        // Shift+E (or the touch exit button) still leaves the vehicle.
        if (command === 'interact' && !input.getSnapshot().sprint
            && strandedQuote() && buyEmergencyFuel()) return;
        if (!canExitCityVehicle(drive.definition, {
          speed: driveSpeed(drive), yawRate: drive.controller.yawRate,
          grounded: drive.controller.grounded,
        })) return;
        const pose = drivePose(drive);
        const candidates = cityVehicleExitCandidates(
          drive.definition, drive, pose);
        // Dry stand first (dock/shore/ground beside the vehicle),
        // then a swim entry for water kinds and sunk land vehicles.
        for (const spot of candidates) {
          // Support layer first, then placed deck/dock tops (solids are
          // not support layers, but a pier beside a boat is an exit).
          const supports = [cityDryVehicleSupport(source.layersAt(spot), pose.y, 2.2),
            ...source.solidsNear(spot, 0)
              .filter(solid => spot.x >= solid.bounds.min.x
                && spot.x <= solid.bounds.max.x
                && spot.z >= solid.bounds.min.z
                && spot.z <= solid.bounds.max.z)
              .map(solid => solid.top)];
          let stand: PhysicsPose['position'] | null = null;
          for (const y of supports) {
            if (y === null || Math.abs(y - pose.y) > 2.2) continue;
            stand = physics.findCharacterStand(spot, PLAYER_HALF_EXTENTS,
              drive.body, true, y);
            if (stand && physics.isCharacterClear(stand, PLAYER_HALF_EXTENTS))
              break;
            stand = null;
          }
          if (!stand) continue;
          player = newPlayer(stand); playerAlive = true;
          heading = pose.yaw; gait = 'idle';
          leaveVehicle();
          input.reset(); controls?.reset();
          return;
        }
        if (drive.definition.medium === 'water'
            || source.waterAt(pose) !== null) {
          for (const spot of candidates) {
            const centre = { ...spot, y: source.waterLevelAt(spot) + .35 };
            if (!isSwimmableAt(source, centre, centre.y, centre.y - .9)
              || !physics.isCharacterClear(centre, PLAYER_HALF_EXTENTS))
              continue;
            player = newPlayer(centre, true); playerAlive = true;
            heading = pose.yaw; gait = 'idle';
            leaveVehicle();
            input.reset(); controls?.reset();
            return;
          }
        }
        showNotice(drive.definition.kind === 'helicopter'
          ? 'No safe place to exit — land on flat ground'
          : 'No safe place to exit here');
      } else {
        const seat = benchCandidate();
        const near = candidateDrive();
        // The nearer of bench and vehicle wins the interact key.
        if (seat && (!near || seat.distance <= near.distance)) {
          bench.sit(seat, player.getPose().position, heading);
          player.dispose(); playerAlive = false;
          gait = 'idle'; input.reset(); controls?.reset();
        } else if (!near && tryTakeover()) {
          // Traffic takeover consumed the interact (original order:
          // a placed vehicle in reach wins over takeover).
        } else if (near) {
          const drive = near.drive;
          // Theft, original parity: vehicle-spawn exempt, static
          // witnessed within 5 m, helicopter outright aircraft theft.
          const position = player.getPose().position;
          const jobBoarded=vehicleJobs.boarded(drive.placement.id,drive.body.id);
          const owned=!!ledger.right(drive.placement.id,drive.placement.assetId);
          const ambulanceSite=poiIndex.inventoryOwner.get(drive.placement.id);
          if(ambulanceSite?.role==='hospital'&&!vehicleJobs.active()&&deliveries.objective()?.kind!=='dropoff'){
            const previous=emergency.snapshot();
            if(emergencyVehicle!==drive.placement.id){emergency=createEmergencyCalls(poiIndex.emergency.filter(call=>call.id.startsWith('city:'+ambulanceSite.id+':')),wallet.credit,{completed:previous.completed,bestChain:previous.bestChain});emergencyVehicle=drive.placement.id;}
            emergency.start();
          }
          const firstEntry = !!police && !jobBoarded && !owned && !stolen.has(drive.placement.id);
          const report = cityVehicleTheftReport(drive.definition,
            drive.placement.role, firstEntry,
            firstEntry && theftWitness(position));
          const pose = drivePose(drive);
          syncVehicleController(drive.controller, {
            ...pose, vx: 0, vz: 0, yawRate: 0,
          });
          resetVehicleControllerMotion(drive.controller, { vx: 0, vz: 0, yawRate: 0 }, pose.yaw);
          if (drive.definition.kind === 'helicopter')
            drive.controller.grounded = true;
          player.dispose(); playerAlive = false;
          if (!drive.kinematic) physics.setDrivingActive(drive.body, true);
          driving = drive; gait = 'idle'; input.reset(); controls?.reset();
          captureVehicle(drive);
          markDirty();
          drivingDriver = scene.addResident('city-driver:' + drive.placement.id);
          if (firstEntry && drive.placement.role !== 'vehicle-spawn')
            stolen.add(drive.placement.id);
          if (report) police?.wanted.report(report, position);
          if (drive.definition.medium === 'land') {
            audio.play('carDoorClosing', .4);
            if (drive.definition.engineId
                && !drive.controller.damage.disabled)
              audio.startPlayerEngine(drive.definition.engineId);
          }
        }
      }
    };
    residencyCenter = { ...startPoint };
    let previousY = start.y, fallSpeed = 0;
    let saveTimer = 0, ambienceTimer = 0, trafficAudioTimer = 0;
    let inRestricted=false;
    const clock = createFixedStepClock(() => {
      if (isPaused()) return false;
      const thunder = atmosphereClock.advance(dt);
      deliveries.step(dt);vehicleJobs.step(dt);emergency.step(dt);
      if(emergencyVehicle&&emergency.objective()&&(wreckedIds.has(emergencyVehicle)||drives.get(emergencyVehicle)?.controller.damage.disabled)){emergency.fail('Ambulance lost or disabled');markDirty();}
      const activeJob=vehicleJobs.active();if(activeJob?.vehicle!==null&&activeJob?.vehicle!==undefined){const activeDrive=[...drives.values()].find(d=>d.body.id===activeJob.vehicle);if(!activeDrive||activeDrive.controller.damage.disabled)vehicleJobs.fail(activeDrive?'Vehicle disabled. Pick another job.':'Vehicle lost. Pick another job.');}

      if (thunder) audio.playThunder(thunder);
      healthCooldown = Math.max(0, healthCooldown - dt);
      const snapshot = input.getSnapshot(), actions = controls?.movement(snapshot) ?? snapshot;
      const axes = movementAxes(actions);
      mergedAxes = axes;
      cameraHeading.step(
        driving ? yawOf(physics.getPose(driving.body))
          : bench.active() ? bench.pose()?.yaw ?? null : null,
        dt, combineCameraOrbit(input.cameraOrbit(), controls?.cameraOrbit() ?? 0));
      const carSpeed = driving ? driveSpeed(driving) : null;
      cameraLens.step(carSpeed, bench.active(),
        input.cameraCloseHeld() || controls?.zoomHeld() === true, dt);
      const walkingFrom = driving || bench.active() || pendingRespawn
        ? null : player.getPose().position;
      if (bench.active()) {
        const benchEvent = bench.step(dt, Math.hypot(axes.horizontal, axes.forward));
        if (benchEvent === 'stand-requested') tryStandFromBench();
        else if (benchEvent === 'stood') {
          const at = bench.exitPose()!;
          player = newPlayer(at.position); playerAlive = true;
          heading = at.yaw; gait = 'idle'; previousY = at.position.y; fallSpeed = 0;
        }
      } else if (driving) {
        stepDrivingVehicle(axes,
          'sprint' in actions && actions.sprint === true);
      } else if (!pendingRespawn) {
        if (knockdown.active()) {
          const centre = player.getPose().position;
          const half = knockdown.snapshot().prone ? .43 : PLAYER_HALF_EXTENTS.y;
          if (isSwimmableAt(source, centre, centre.y, centre.y - half)) {
            knockdown.reset();
            physics.setCharacterProne(player.physicsBody(), false);
          }
        }
        if (knockdown.active()) {
          const away = knockdown.snapshot().away;
          const down = knockdown.step(dt,
            () => physics.canCharacterStand(player.physicsBody(), away));
          physics.setCharacterProne(player.physicsBody(), down.prone, away);
          physics.setCharacterVelocity(player.physicsBody(), { x: 0, z: 0 });
          heading = down.yaw;
        } else {
          // Walking axes are camera-relative, as in the original world.
          const yaw = cameraHeading.getYaw();
          player.step({ ...actions, axes: {
            horizontal: axes.horizontal * Math.cos(yaw) - axes.forward * Math.sin(yaw),
            forward: axes.horizontal * Math.sin(yaw) + axes.forward * Math.cos(yaw),
          } }, combatInput?.aim() ? AIM_PACE : 1);
        }
      }
      stepParkedVehicles();
      const focus = focusPoint();
      const view = scene.getGroundViewBounds();
      const readyAt = (point: Point) => source.readinessAt(point).ready;
      const context = lifeContextAt(focus);
      updateCityProps(focus, view);
      // Every play admission shares neighbourhood/visibility/
      // collider-readiness + footprint clearance vs parked/driven cars.
      const driveBlockers = [...drives.values()].map(drive => {
        const pose = physics.getPose(drive.body);
        return { x: pose.position.x, z: pose.position.z, radius: 2.4,
          halfWidth: drive.halfX, halfLength: drive.halfZ,
          yaw: yawOf(pose), honk: true,
          y: pose.position.y, halfHeight: drive.halfY };
      });
      traffic?.update(focus, view, context.dense, {
        ready: (point, radius) => source.readinessAt(point, radius).ready,
        blockers: driveBlockers,
      });
      // Lane residents and living authored markers alike block
      // traffic, with real centre height so decks stay separate.
      const pedestrianBlockers = (pedestrians?.snapshot().live ?? [])
        .map(actor => ({ x: actor.x, z: actor.z, radius: .4,
          y: (actor.footY ?? 0) + RESIDENT_HALF_HEIGHT,
          halfHeight: RESIDENT_HALF_HEIGHT }));
      const cruiserBlocker = police?.blockers().map(blocker =>
        ({ x: blocker.x, z: blocker.z, radius: 2.4,
          halfWidth: blocker.halfWidth, halfLength: blocker.halfLength,
          yaw: blocker.yaw, y: blocker.y, halfHeight: blocker.halfHeight,
          honk: true })) ?? [];
      traffic?.step(dt, [
        { x: focus.x, z: focus.z, radius: driving ? 2.4 : .5, honk: true,
          y: focus.y,
          halfHeight: driving ? driving.halfY : PLAYER_HALF_EXTENTS.y,
          ...(driving ? { halfWidth: driving.halfX,
            halfLength: driving.halfZ,
            yaw: yawOf(physics.getPose(driving.body)) } : {}) },
        ...pedestrianBlockers, ...cruiserBlocker,
        ...driveBlockers.filter(blocker => !driving
          || Math.hypot(blocker.x - focus.x, blocker.z - focus.z) > .1),
      ]);
      syncTraffic();
      // Adopted traffic cars release far away and unseen (original
      // residency rule, cap TAKEOVER_MAX_ADOPTED at takeover time).
      for (const [id, drive] of drives) {
        if (!drive.adopted || drive === driving) continue;
        const pose = drivePose(drive);
        const inView = pose.x >= view.min.x - 12 && pose.x <= view.max.x + 12
          && pose.z >= view.min.z - 12 && pose.z <= view.max.z + 12;
        if (!adoptedReleaseDue({
          distance: Math.hypot(pose.x - focus.x, pose.z - focus.z),
          inView, occupied: false,
        })) continue;
        drive.art.dispose();
        physics.removeBody(drive.body);
        drives.delete(id);
      }
      // Pedestrians/markers/police share the fixed step; hazards are
      // the player, traffic and the cruiser, threats carry velocities.
      const trafficSnapshot = traffic?.snapshot() ?? [];
      const hazards = [
        { x: focus.x, z: focus.z, radius: driving ? 2.6 : .55 },
        ...trafficSnapshot.map(car => ({ x: car.x, z: car.z, radius: 2.4 })),
        ...cruiserBlocker,
      ];
      const threats = {
        ...(!driving && !bench.active() && !pendingRespawn && playerAlive
          ? { walker: { x: focus.x, z: focus.z,
              dx: Math.sin(heading), dz: Math.cos(heading),
              sprint: 'sprint' in actions && actions.sprint === true } }
          : {}),
        vehicles: [
          ...(driving ? [{ x: focus.x, z: focus.z,
            vx: driving.controller.vx, vz: driving.controller.vz,
            halfWidth: driving.halfX, halfLength: driving.halfZ, player: true }] : []),
          ...trafficSnapshot.map(car => ({ x: car.x, z: car.z,
            vx: Math.sin(car.yaw) * car.speed, vz: Math.cos(car.yaw) * car.speed,
            halfWidth: (TRAFFIC_VEHICLES[car.variant]?.size[0] ?? 2) * .42,
            halfLength: (TRAFFIC_VEHICLES[car.variant]?.size[2] ?? 5) * .42 })),
        ],
      };
      pedestrians?.update(focus, view,
        pedestrianTargetCount(phase ?? 'day',
          atmosphereClock.weather.precipitation > .015, context.zoneDensity),
        hazards, readyAt);
      pedestrians?.step(dt, hazards, readyAt, threats);
      markers?.setCap(Math.max(0, 24 - (pedestrians?.authoredCount() ?? 0)));
      markers?.update(focus, view, (point, radius) =>
        source.readinessAt(point, radius).ready,
        { ...(phase ? { phase } : {}),
          raining: atmosphereClock.weather.precipitation > .015 });
      markers?.step(dt, (point, radius) => source.readinessAt(point, radius).ready
        && source.supportY(point, (point as { y?: number }).y) !== null);
      const restricted=poiIndex.sites.some(p=>p.role==='restricted'&&Math.hypot(p.placement.point.x-focus.x,p.placement.point.z-focus.z)<5&&Math.abs(p.entrance.y-focus.y)<2.4);
      if(restricted&&!inRestricted)police?.wanted.report('trespass',focus);
      inRestricted=restricted;
      police?.update(focus, view, (point, radius) =>
        source.readinessAt(point, radius).ready);
      police?.beforeStep(dt, (point, radius) =>
        source.readinessAt(point, radius).ready);
      physics.step();
      // Pending respawn retries only after traffic and physics moved,
      // so a car clearing the spawn frees the stand in the same step.
      if (pendingRespawn) retryPendingRespawn();
      // Knockable-prop impact audio on the activation edge (shared
      // policy/material, original speeds).
      {
        // Water/air kinds are kinematic, not driving chassis: no
        // impact record exists to query for them (see policy).
        const driven = driving;
        const collision = driven
          ? propImpactCollision(driven.kinematic,
            () => physics.getDrivingImpact(driven.body)) : null;
        for (const prop of cityProps.values()) {
          const active = physics.isPropActive(prop.body);
          const speed = propImpactSoundSpeed({
            wasActive: prop.wasActive, active,
            ownHit: collision?.bodies.includes(prop.body) ?? false,
            collisionSpeed: collision?.speed ?? 0,
          });
          if (speed !== null) audio.playImpact({
            speed, material: propImpactMaterial(prop.definition.id),
            ...spatialAudio(physics.getPose(prop.body).position),
          });
          prop.wasActive = active;
        }
      }
      if (driving) {
        const drive = driving;
        const pose = physics.getPose(drive.body);
        const yaw = yawOf(pose);
        const forwardSpeed = drive.controller.vx * Math.sin(yaw)
          + drive.controller.vz * Math.cos(yaw);
        if (drive.definition.medium === 'land') {
          const contactY = pose.position.y - drive.halfY - .04;
          const y = cityDryVehicleSupport(source.layersAt(pose.position), contactY);
          chargeVehicleControllerFuel(drive.controller,
            Math.hypot(pose.position.x - drive.controller.x, pose.position.z - drive.controller.z));
          if (y !== null) {
            physics.setDrivingHeight(drive.body, y + drive.halfY + .04);
          } else if (source.waterAt(pose.position)) {
            // Driven into water: no hovering on the last support. The
            // chassis sinks toward the bed/waterline, traction is gone
            // (water sampler), exit into swimming stays available.
            const bed = source.layersAt(pose.position)
              .filter(layer => layer.role === 'bed')
              .sort((a, b) => b.y - a.y)[0]?.y;
            const floor = Math.max(bed ?? -Infinity,
              source.waterLevelAt(pose.position) - drive.height * .8);
            const datum = Math.max(floor, contactY - .55 * dt);
            physics.setDrivingHeight(drive.body, datum + drive.halfY + .04);
          }
          if (drive.controller.damage.disabled) audio.stopPlayerEngine();
          else if (drive.definition.engineId)
            audio.updatePlayerEngine({
              speed: forwardSpeed,
              throttle: Math.max(0, axes.forward),
              brake: Math.max(0, -axes.forward),
            }, dt);
          const impact = physics.getDrivingImpact(drive.body);
          if (impact.speed > 0) {
            applyVehicleControllerImpact(drive.controller, impact.speed);
            // A struck parked vehicle takes the mass-scaled share.
            for (const other of drives.values()) {
              if (other === drive || !impact.bodies.includes(other.body))
                continue;
              applyVehicleControllerImpact(other.controller,
                impact.speed * drive.definition.massKg
                  / other.definition.massKg);
            }
          }
          if (impact.speed >= 4) pedestrians?.reportCrash(pose.position, impact.bodies);
          if (police && impact.speed > 1.15) {
            const residentDown = pedestrians?.roadKnockdown(impact.bodies, pose.position);
            const officerDown = police.roadKnockdown(impact.bodies, pose.position);
            if (residentDown || officerDown)
              police.wanted.report('run-over', pose.position);
          }
          applyDamage(impactHealthCost(impact.speed, true));
        } else if (drive.controller.damage.disabled) {
          audio.updateCraft(null, dt);
        } else {
          audio.updateCraft({
            kind: drive.definition.kind === 'helicopter' ? 'helicopter'
              : drive.definition.kind === 'jet-ski' ? 'jet-ski' : 'boat',
            speed: forwardSpeed,
            throttle: axes.forward,
            verticalSpeed: drive.controller.verticalSpeed,
            grounded: drive.controller.grounded,
          }, dt);
        }
      } else if (!bench.active() && !pendingRespawn) {
        const p = player.getPose().position;
        gait = 'idle';
        const swimming = player.getSnapshot().locomotion === 'swimming';
        // Fall damage from the measured vertical speed at landing.
        const vy = (p.y - previousY) / dt;
        if (!swimming && vy < fallSpeed) fallSpeed = vy;
        if (!swimming && fallSpeed < -6 && vy > -1.5) {
          applyDamage(impactHealthCost(-fallSpeed, false));
          fallSpeed = 0;
        } else if (vy > -1.5) fallSpeed = 0;
        previousY = p.y;
        if (walkingFrom) {
          // As in the original game, face the actual collision-resolved
          // movement. player.step() sets intent; only physics.step() moves it.
          const dx = p.x - walkingFrom.x, dz = p.z - walkingFrom.z;
          if (Math.hypot(dx, dz) > .005) {
            heading = Math.atan2(dx, dz);
            gait = actions.sprint ? 'run' : 'walk';
          }
        }
        if (!swimming) {
          const roadImpact = physics.getWalkerRoadImpact(player.physicsBody());
          if (roadImpact) {
            if (knockdown.trigger(roadImpact)) {
              heading = knockdown.snapshot().yaw;
              combatInput?.clear();
            }
            applyDamage(impactHealthCost(roadImpact.speed, false));
          }
        }
        if (knockdown.active()) { gait = 'idle'; heading = knockdown.snapshot().yaw; }
        const surface = (swimming ? 'water'
          : source.surfaceAt(p, p.y - PLAYER_HALF_EXTENTS.y).kind) as FootstepSurface;
        audio.updateFootsteps({
          motion: swimming ? 'idle' : gait, seconds: atmosphereClock.seconds, surface,
        });
      }
      audio.updatePlayerFeedback({
        locomotion: driving || bench.active() || pendingRespawn
          ? 'seated' : player.getSnapshot().locomotion,
        moving: gait !== 'idle' || !!driving,
        y: focusPoint().y,
      }, dt);
      // Weapons: shared session/input; NPC hits knock the resident or
      // officer down and feed wanted exactly like the original.
      if (combat && combatInput) {
        combat.step(dt, combatCast);
        for (const event of combat.drainEvents())
          if (event === 'reload-started') audio.play('gunReload', .5);
        if (controls?.takeReload() && canUseCombat()) combat.reload();
        if (!driving && !bench.active() && !pendingRespawn && canUseCombat()) {
          const position = player.getPose().position;
          const fireAt = (ground: { x: number; z: number }, aimed: boolean) => {
            lastCombatResident = null;
            if (!combat.fire(position, ground, aimed, combatCast)) return;
            heading = pointerHeading(position, ground) ?? heading;
            if (lastCombatResident) {
              pedestrians?.roadKnockdown([lastCombatResident], position);
              police?.roadKnockdown([lastCombatResident as PhysicsBody], position);
            }
            if (combat.slot() === 'pistol') {
              audio.play('gunShot', .58);
              const lastShot = combat.snapshot().last;
              if (lastShot?.blocked) audio.playBulletImpact(spatialAudio(lastShot.end));
              police?.wanted.pistol(position, lastShot?.npc === true);
            }
          };
          const cursor = combatInput.point();
          const aimGround = cursor && combat.slot() === 'pistol'
            && !combatInput.wheelOpen()
            ? scene.pickGround(cursor.x, cursor.y) : null;
          if (aimGround) heading = pointerHeading(position, aimGround) ?? heading;
          const trigger = combatInput.takeShot();
          const ground = trigger && scene.pickGround(trigger.point.x, trigger.point.y);
          if (trigger && ground) fireAt(ground, trigger.aiming);
          if (controls && combat.slot() !== 'hands') {
            const officer = police?.snapshot().officer;
            const candidates = [
              ...(pedestrians?.snapshot().live ?? []),
              ...(officer ? [officer.position] : []),
            ];
            const target = touchAimTarget(position, cameraHeading.getYaw(),
              candidates, controls.aimActive(),
              combat.slot() === 'snowball' ? 10 : 18);
            touchAimLocked = target.locked;
            if (controls.aimActive() || controls.fireHeld()) heading = target.heading;
            if (controls.fireHeld()) fireAt(target.point, controls.aimActive());
          } else touchAimLocked = false;
        } else touchAimLocked = false;
        combatInput.sync();
      }
      if (police) {
        const body = driving?.body
          ?? (playerAlive && !bench.active() ? player.physicsBody() : undefined);
        const hit = police.afterStep(dt, { point: focusPoint(), body });
        if (hit) {
          audio.play('gunShot', .44);
          applyDamage(hit);
        }
        settleArrest();
        const response = police.snapshot();
        if (response.cruiser && !response.cruiser.returning && response.stars > 0)
          audio.updateSiren(spatialAudio(response.cruiser.position));
        else if(emergency.objective()&&driving?.placement.id===emergencyVehicle)audio.updateSiren({distance:6,pan:0});
        else audio.updateSiren(null);
      }
      audio.updateBlockedHorns((traffic?.snapshot() ?? []).map(car => ({
        id: car.id, blocked: car.honkBlocked, ...spatialAudio(car),
      })), dt);
      // Rain/night ambience basis, refreshed twice a second like main.
      ambienceTimer -= dt;
      if (ambienceTimer <= 0) {
        ambienceTimer = .5;
        const at = focusPoint();
        const covered = atmosphereClock.weather.precipitation > .015 && scene.rainShelterAt(at);
        audio.setLoop('ambience:rain', atmosphereClock.weather.precipitation > .015 ? 'rain' : null,
          (covered ? .105 : .30) * atmosphereClock.weather.precipitation);
        audio.setShelteredRain(covered ? atmosphereClock.weather.precipitation : 0);
        const context = lifeContextAt(at);
        const levels = ambienceLevels({
          phase, townDensity: context.townDensity, coastal: context.coastal,
          industrialDistance: context.industrialDistance,
          natureDensity: context.natureDensity,
        });
        audio.setLoop('ambience:traffic', levels.traffic ? 'traffic' : null, levels.traffic);
        audio.setLoop('ambience:waves', levels.waves ? 'waves' : null, levels.waves);
        audio.setLoop('ambience:seagulls', levels.seagulls ? 'seagulls' : null, levels.seagulls);
        audio.setLoop('ambience:night', levels.night ? 'night' : null, levels.night);
        audio.setIndustrialHum(levels.industrialHum);
      }
      trafficAudioTimer -= dt;
      if (trafficAudioTimer <= 0) {
        trafficAudioTimer = .1;
        const at = focusPoint();
        audio.updateTrafficEngines((traffic?.snapshot() ?? []).map(car => ({
          id: car.id, vehicleId: car.id, speed: car.speed,
          distance: Math.hypot(car.x - at.x, car.z - at.z),
        })));
      }
      wallet.step(dt);
      walletView.update(wallet.snapshot());
      if (noticeUntil && atmosphereClock.seconds > noticeUntil) { notice.hidden = true; noticeUntil = 0; }
      captureSafePlace(dt);
      if (Math.hypot(lastSafePlace.x - lastSavedPlace.x,
        lastSafePlace.z - lastSavedPlace.z) > 2) markDirty();
      saveTimer += dt;
      if (saveTimer >= 5) {
        saveTimer = 0;
        if ((driving && !driving.adopted) || vehicleStateDirty) markDirty();
        void saveProgress();
      }
      if (Math.hypot(focus.x - residencyCenter.x, focus.z - residencyCenter.z) > 32) {
        residencyCenter = { x: focus.x, z: focus.z };
        refreshResidency(residencyCenter);
      }
      fishing.step(dt,focusPoint(),!driving&&!bench.active()&&!pendingRespawn&&playerAlive&&player.getSnapshot().locomotion!=='swimming'&&!knockdown.active());
      const touchCommand = controls?.takeCommand();
      if (input.takeInteract() || touchCommand)
        action(touchCommand === 'exit' ? 'exit' : 'interact');
      return true;
    });
    let wasPaused = false;
    function render(time?: number) {
      // The first synchronous draw is not a frame tick. Only the first
      // requestAnimationFrame timestamp establishes this Play clock's epoch,
      // otherwise time spent in the title screen/editor becomes physics debt.
      const paused = isPaused();
      if(interiorId){clock.reset();return;}
      if (paused !== wasPaused) { wasPaused = paused; audio.setPaused(paused); }
      const simStart = debug.active() ? performance.now() : undefined;
      const timing = time === undefined || paused
        ? { alpha: 1, steps: 0, backlogSeconds: 0 }
        : clock.advance(time);
      if (paused) { clock.reset(); input.reset(); controls?.reset(); }
      const physicsMs = simStart === undefined ? 0 : performance.now() - simStart;
      const { alpha } = timing;
      const damagedVehicles: {
        id: string; position: { x: number; y: number; z: number };
        yaw: number; size: [number, number, number];
        damage: Drive['controller']['damage'];
      }[] = [];
      for (const drive of drives.values()) {
        const pose = physics.getPose(drive.body, alpha), { x, y, z } = pose.position;
        // Art origin offset was baked into the initial placement; moving
        // vehicles re-anchor at the body centre like the v1 sandbox.
        const { dx, dz } = drive.artOffset;
        const yaw = yawOf(pose), c = Math.cos(yaw - drive.placement.yaw), s = Math.sin(yaw - drive.placement.yaw);
        const wheels = drive.controller.wheels;
        const lean = (drive.definition.twoWheel
          ? motorcycleLean(drive.controller, yaw) : 0) + (wheels?.roll ?? 0);
        const artPosition: [number, number, number] = [
          x + dx * c + dz * s,
          y - drive.halfY + (wheels?.heave ?? 0),
          z - dx * s + dz * c,
        ];
        scene.moveVehicle(drive.id, artPosition, yaw,
          drive.definition.kind === 'helicopter' ? drive.spin : undefined,
          lean, wheels?.pitch ?? 0);
        scene.setVehicleNightState(drive.id, {
          on: driving === drive, player: driving === drive,
          braking: driving === drive && mergedAxes.forward < 0,
        });
        if (drive.controller.damage.integrity < .98)
          damagedVehicles.push({
            id: drive.id,
            position: { x: artPosition[0], y: artPosition[1], z: artPosition[2] },
            yaw, size: [drive.width, drive.height, drive.length],
            damage: drive.controller.damage,
          });
        if (driving === drive && drivingDriver) {
          const seat = cityVehicleSeat(drive.definition,
            { x, y: y - drive.halfY, z, yaw }, drive.scale);
          drivingDriver.move({
            x: seat.x, z: seat.z, yaw, motion: 'idle',
            seconds: atmosphereClock.seconds, footY: seat.footY,
            ...(seat.riding ? { riding: { lean } }
              : { shopPose: 'sit' as const }),
          });
        }
      }
      for (const prop of cityProps.values()) {
        const pose = physics.getPose(prop.body, alpha);
        prop.visual.update(pose);
        if (prop.definition.id === 'street-light')
          scene.updateStreetLight('city-play:' + prop.placement.id,
            [pose.position.x, pose.position.y, pose.position.z],
            propLampOn(pose.rotation));
      }
      scene.setVehicleDamage(damagedVehicles,
        Math.max(0, physics.getStepCount() - 1 + alpha) * dt);
      scene.setJetSpray(driving?.definition.kind === 'jet-ski' ? (() => {
        const pose = drivePose(driving);
        return { x: pose.x, z: pose.z, yaw: pose.yaw,
          speed: driving.controller.vx * Math.sin(pose.yaw)
            + driving.controller.vz * Math.cos(pose.yaw) };
      })() : null, Math.max(timing.steps, 1) * dt);
      fuelView.update(driving && driving.definition.fuelTankLitres > 0
        ? driving.controller.fuel : undefined);
      const trafficSnapshot = traffic?.snapshot() ?? [];
      const night = phase === 'night' || phase === 'dusk';
      for (const car of trafficSnapshot)
        scene.setVehicleNightState('traffic:city-play:' + car.id, { on: night });
      const benchPose = bench.pose(alpha);
      const pose: PhysicsPose = driving ? physics.getPose(driving.body, alpha)
        : benchPose ? {
            position: benchPose.position,
            rotation: { x: 0, y: Math.sin(benchPose.yaw / 2), z: 0, w: Math.cos(benchPose.yaw / 2) },
          }
        : pendingRespawn
          ? { position: spawn, rotation: { x: 0, y: 0, z: 0, w: 1 } }
          : player.getPose(alpha);
      const swimming = !driving && !bench.active() && !pendingRespawn
        && player.getSnapshot().locomotion === 'swimming';
      const seat = benchCandidate();
      const nearby = !!candidateDrive();
      const takeover = !nearby && !seat ? takeoverCandidate() : undefined;
      if (takeoverDenied && takeover?.car.id !== takeoverDenied)
        takeoverDenied = null;
      const stranded = strandedQuote();
      const poiHint=currentPoiHint();
      const objective=emergency.objective(),delivery=deliveries.objective(),job=vehicleJobs.active();
      const mission=objective?{kind:objective.kind,title:'Ambulance shift',message:objective.stop.name+' · $'+objective.reward,cancelLabel:'End shift'} as const:job?{kind:job.vehicle===null?'vehicle-pickup':'vehicle-dropoff',title:job.job.title,message:(job.vehicle===null?'Board assigned vehicle':'Deliver to '+job.job.dropoff.name)+' · $'+job.job.reward} as const:delivery;
      missionView.update(mission);
      const stop=objective?.stop??(job?job.vehicle===null?job.job.offer:job.job.dropoff:delivery?.stop);
      scene.setDeliveryMarker(stop?{x:stop.x,z:stop.z,y:source.supportY(stop)??0}:null);
      const call=emergency.objective();
      const patientSite=call?.kind==='emergency-pickup'?poiIndex.sites.find(p=>p.road&&Math.hypot(p.road.x-call.stop.x,p.road.z-call.stop.z)<.01):undefined;
      if(patientSite&&Math.hypot(pose.position.x-patientSite.entrance.x,pose.position.z-patientSite.entrance.z)<70&&source.readinessAt(patientSite.entrance,.5).ready){
        if(patientId!==call!.call.id){patientArt?.dispose();patientArt=scene.addResident('city-emergency:patient');patientId=call!.call.id;}
        patientArt?.move({x:patientSite.entrance.x,z:patientSite.entrance.z,footY:patientSite.entrance.y,yaw:0,motion:'idle',seconds:atmosphereClock.seconds,reaction:{stage:'fall',progress:1}});
      }else if(patientArt){patientArt.dispose();patientArt=null;patientId=null;}
      if(call&&driving&&driving.placement.id===emergencyVehicle){const at=physics.getPose(driving.body,alpha);scene.setEmergencyLights({position:{...at.position,y:at.position.y+driving.halfY+.06},yaw:yawOf(at)},atmosphereClock.seconds);}else scene.setEmergencyLights(null,atmosphereClock.seconds);
      const activeFishing=fishing.state();if(activeFishing){fishingArt??=scene.addLineFishing();fishingArt.update(activeFishing);}else if(fishingArt){fishingArt.dispose();fishingArt=null;}
      const closest=playerAlive&&!driving?poiIndex.nearby(player.getPose().position,3.8):undefined;
      poiSign.hidden=!closest;poiSign.textContent=closest?.name??'';
      const text = pendingRespawn ? 'Respawning…'
        : bench.active() ? 'E · Stand'
        : poiHint ? 'E · '+poiHint
        : driving && stranded
          ? 'E · Emergency fuel ' + (stranded.price ? '$' + stranded.price : 'free')
            + ' · Shift+E exit'
        : driving?.controller.damage.exploded ? 'E · Exit wreck'
        : driving?.definition.kind === 'helicopter'
          ? controls
            ? 'Hold Lift to climb or descend · Forward/Back + stick to fly · land to exit'
            : driving.controller.grounded
              ? 'WASD · Fly · Space up · E exit'
              : 'WASD · Fly · Space up · Shift down · land to exit'
        : driving?.definition.medium === 'water' ? 'WASD · Sail · E to exit'
        : driving?.definition.kind === 'bicycle' ? 'WASD · Ride · E to exit'
        : driving ? 'WASD · Drive · E to exit'
        : seat && !nearby ? 'E · Sit'
        : nearby ? 'E · Enter vehicle'
        : takeover ? takeoverDenied
          ? 'No safe room for driver exit' : 'E · Take over vehicle'
        : swimming ? 'WASD · Swim · M map · Esc pause'
        : 'WASD · Walk · M map · Esc pause';
      if (hint.textContent !== text) hint.textContent = text;
      controls?.update(touchModeForVehicleKind(driving?.definition.kind),
        poiHint ?? (driving && stranded ? 'Emergency fuel'
          : driving ? 'Exit vehicle' : nearby ? 'Enter vehicle'
          : takeover ? 'Take over vehicle'
          : seat || bench.active() ? 'Sit / stand' : 'Interact'),
        !!driving);
      const combatUsable = !!combatInput && canUseCombat();
      controls?.showLoadout(combatUsable);
      const combatSnap = combat?.snapshot();
      controls?.setCombat({ fire: combatUsable && combat?.slot() !== 'hands',
        aim: combatUsable && combat?.slot() === 'pistol',
        reload: combatUsable && combat?.slot() === 'pistol',
        reloadReady: !!combatSnap && combatSnap.ammo < combatSnap.magazineSize
          && !combatSnap.reloading });
      combatInput?.setTouchReticle(combatUsable && combat?.slot() !== 'hands',
        controls?.aimActive() ?? false, touchAimLocked);
      combatView?.setAmmo(combatUsable && combat?.slot() === 'pistol' && combatSnap
        ? combatSnap.ammo + ' / ' + combatSnap.magazineSize
          + (combatSnap.reloading ? ' · reloading' : '') : null);
      phase = scene.updateDayNight(atmosphereClock.seconds * 1000) ?? phase;
      pedestrians?.render(alpha);
      markers?.render(alpha);
      if (police) {
        scene.setPoliceVisuals(police.render(alpha));
        const state = police.snapshot();
        wantedView?.update(state, state.cruiser !== null);
        minimap.setSearchPoint(state.searching
          ? state.lastSeen ?? state.incident : null);
      }
      scene.setTrafficSignals(traffic?.signalVisuals(pose.position,
        scene.getGroundViewBounds()) ?? []);
      minimap.setPhase(phase);
      minimap.update(pose.position, cameraHeading.getYaw(alpha), !!driving);
      scene.updateWeather(atmosphereClock.weather, atmosphereClock.atmosphere,
        pose.position, atmosphereClock.seconds, atmosphereClock.surfaceWater());
      scene.updateTracks({
        focus: pose.position,
        player: driving || bench.active() || swimming ? null : {
          id: 'player', x: pose.position.x, z: pose.position.z,
          y: pose.position.y - PLAYER_HALF_EXTENTS.y, yaw: heading, motion: gait,
        },
        npcs: (pedestrians?.snapshot().live ?? []).map(actor => ({
          id: 'npc:' + actor.id, x: actor.x, z: actor.z,
          y: actor.footY ?? 0, yaw: actor.yaw, motion: actor.motion,
        })),
        vehicles: [
          ...(driving ? [{
            id: 'player:' + driving.id, x: pose.position.x, z: pose.position.z,
            y: pose.position.y - driving.halfY, yaw: yawOf(pose),
            speed: driving.controller.vx * Math.sin(yawOf(pose))
              + driving.controller.vz * Math.cos(yawOf(pose)),
            halfWidth: driving.halfX, halfLength: driving.halfZ,
            brake: Math.max(0, -mergedAxes.forward),
          }] : []),
          ...trafficSnapshot.flatMap(car => {
            const item = trafficArt.get(car.id);
            return item ? [{
              id: 'traffic:' + car.id, x: car.x, z: car.z, y: car.y, yaw: car.yaw, speed: car.speed,
              halfWidth: item.halfWidth, halfLength: item.halfLength,
            }] : [];
          }),
          ...(police?.snapshot().cruiser ? [{
            id: 'police:cruiser',
            x: police.snapshot().cruiser!.position.x,
            z: police.snapshot().cruiser!.position.z,
            y: police.snapshot().cruiser!.position.y - .8,
            yaw: police.snapshot().cruiser!.yaw, speed: 0, halfWidth: .95, halfLength: 2.4,
          }] : []),
        ],
      // Real accepted simulation delta: zero while paused, and at
      // 120 Hz the alternating 0/1 steps sum to true track time.
      }, timing.steps * dt);
      scene.setCameraTarget(pose.position, cameraHeading.getYaw(alpha));
      scene.setCameraZoom(cameraLens.getZoom(alpha));
      const down = knockdown.snapshot();
      scene.renderFrame(pose, !driving, {
        motion: bench.active() || down.active ? 'idle' : gait,
        yaw: benchPose?.yaw ?? (down.active ? down.yaw : activeFishing ? Math.atan2(activeFishing.spot.water.x-activeFishing.origin.x,activeFishing.spot.water.z-activeFishing.origin.z) : heading),
        seconds: atmosphereClock.seconds, swimming,
        ...(activeFishing?{fishingLift:activeFishing.stage==='caught'?Math.min(1,activeFishing.age*2.7):.2}:{}),
        benchPose: benchPose?.amount ?? 0,
        ...(down.reaction ? { reaction: down.reaction } : {}),
        ...(combat ? { weaponVisuals: combat.visuals(),
          ...(canUseCombat() ? { weapon: combat.slot() } : {}) } : {}),
      });
      if (time !== undefined && debug.active()) debug.update(time, () => {
        const counts = scene.getRenderCounts();
        return { backend: scene.backend, triangles: counts.triangles, drawCalls: counts.drawCalls,
          activeTiles: detail.size, pendingLoads: 0, actors: physics.getSnapshot().characters,
          physicsMs, quality: currentQuality };
      });
      if (inspect) { const snapshot = scene.getSnapshot(); diagnostics.textContent = JSON.stringify({
        position: pose.position, driving: driving?.placement.id ?? null,
        mode, health: health.snapshot().current, balance: wallet.snapshot().balance,
        phase: phase ?? null, paused,
        weather: { phase: atmosphereClock.weather.phase, precipitation: atmosphereClock.weather.precipitation },
        rainReflections: snapshot.rainReflections ?? 'off',
        rainPuddles: snapshot.rainPuddles ?? null, lampHeads: snapshot.lampHeads ?? [],
        swimming, bench: bench.seatId(), dayOffset: dayOffsetBase + atmosphereClock.seconds,
        camera: { yaw: snapshot.camera.yaw, zoom: snapshot.camera.zoomPercent }, 
        legacyPlants: legacyPlants.length, lotDressing: { dressed: lotDressing.dressedLots, patches: lotDressing.patches.length, plants: lotDressing.plants.length, parking: lotDressing.parkedBays, residentLots: [...detail.keys()].filter(k => lotDressing.tiles.has(k)).length }, trafficArrowTriangles: snapshot.trafficArrowTriangles,
        physics: { steps: physics.getStepCount(), seconds: physics.getStepCount() * dt,
          frameSteps: timing.steps, backlogSeconds: timing.backlogSeconds },
        playerArt: snapshot.playerArt,
        drivingArt: driving ? scene.getVehicleArtPose(driving.id) : null,
        drivingMotion: driving ? (() => { const yaw = yawOf(pose); return { yaw, speed: driveSpeed(driving), forward: driving.controller.vx * Math.sin(yaw) + driving.controller.vz * Math.cos(yaw) }; })() : null,
        vehicle: driving ? {
          kind: driving.definition.kind, medium: driving.definition.medium,
          definitionId: driving.definition.id,
          fuel: driving.controller.fuel,
          damage: driving.controller.damage,
          grounded: driving.controller.grounded,
          art: scene.getVehicleArtPose(driving.id),
          seat: cityVehicleSeat(driving.definition, drivePose(driving), driving.scale),
          driverVisible: !!drivingDriver,
        } : null,
        vehicles: [...drives.values()].map(drive => ({
          id: drive.placement.id, kind: drive.definition.kind,
          ...drivePose(drive), fuel: drive.controller.fuel,
          damage: drive.controller.damage,
          art: scene.getVehicleArtPose(drive.id),
        })),
        traffic: trafficSnapshot, trafficOn: !!traffic, trafficDrivers: trafficArt.size,
        props: [...cityProps.values()].map(prop => ({
          id: prop.placement.id, definition: prop.definition.id,
          active: physics.isPropActive(prop.body),
          pose: physics.getPose(prop.body),
        })),
        adopted: [...drives.values()].filter(drive => drive.adopted)
          .map(drive => drive.placement.id),
        takeover: takeoverCandidate()?.car.id ?? null,
        life: {
          pedestrians: pedestrians?.snapshot() ?? null,
          markers: markers || pedestrians ? {
            cap: 24,
            live: [...(markers?.snapshot().live ?? []),
              ...(pedestrians?.snapshot().live ?? [])
                .filter(actor => actor.authored)
                .map(actor => ({ id: actor.id, living: true,
                  x: actor.x, z: actor.z, y: actor.footY ?? 0,
                  yaw: actor.yaw, moving: actor.motion !== 'idle' }))],
            staticCount: (markers?.snapshot().staticCount ?? 0)
              + (pedestrians?.snapshot().authoredStatic ?? 0),
          } : null,
          markerSites: markerSites.length,
          police: police?.snapshot() ?? null,
          cruiserArt: scene.getVehicleArtPose('police:response'),
          combat: combat?.snapshot() ?? null,
          knockdown: knockdown.snapshot(),
          context: lifeContextAt(pose.position),
          signals: traffic?.signalVisuals(pose.position,
            scene.getGroundViewBounds()).length ?? 0,
        },
        pois:{sites:poiIndex.sites.map(p=>({id:p.id,role:p.role,entrance:p.entrance,road:p.road,inventory:p.inventory})),issues:poiIndex.issues,progress:ledger.state(),delivery:deliveries.snapshot(),emergency:emergency.snapshot(),vehicleJobs:vehicleJobs.snapshot(),fishing:fishing.state()},
        tiles: detail.size, objects: residentPlacementCount, scenery: snapshot.scenery, vegetation: snapshot.vegetation,
        drivable: drives.size, revision: doc.revision, spawn: doc.spawn,
        bodies: physics.getSnapshot().bodies,
      }); }
    }
    applyAudio(audioSettings);
    applyQuality(currentQuality);
    applyPuddles(puddleReflections);
    applyWireframe(wireframe);
    render();
    const loop = startFrameLoop({
      requestFrame: cb => window.requestAnimationFrame(cb),
      cancelFrame: id => window.cancelAnimationFrame(id), render, onError,
    });
    cleanups.push(loop.stop);
    playable = true;
    return {
      dispose, backend: scene.backend,
      /** Lifecycle ownership: only now may progress be written/reset. */
      activate() {
        progressWriter.activate();
        updateProgressUi();
        if (dirty) void saveProgress();
      },
      setPaused(p: boolean) {
        if (disposed) return;
        pauseGate.set('external', p);
        audio.setPaused(isPaused());
        input.reset(); controls?.reset();
      },
      setAudio(s: SavedAudio) { if (!disposed) applyAudio(s); },
      setQuality(t: QualityTier) { if (!disposed) applyQuality(t); },
      setPuddleReflections(b: boolean) { if (!disposed) applyPuddles(b); },
      setWireframeView(b: boolean) { if (!disposed) applyWireframe(b); },
    };
  } catch (error) { await dispose(); throw error; }
}
