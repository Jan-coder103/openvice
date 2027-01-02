import { prepareMarketArt, type MarketCatalogArt } from './rendering/market-art.ts';
import { prepareCatalogBoxArt, type CatalogBoxArt } from './world/catalog-box-art.ts';
import { prepareCatalogTileArt } from './world/catalog-tile-art.ts';
import { hasVisibleVehicleDamage, type VehicleDamageVisual } from './rendering/vehicle-damage.ts';
import type { TrackVehicle, TrackWalker } from './rendering/tracks.ts';
import { createOceanComparison, oceanCamera, OCEAN_COMPARISON_MODE } from './profiling/ocean-comparison.ts';
import { createRainComparison, RAIN_COMPARISON_MODE } from './profiling/rain-comparison.ts';
import { BUS_STOPS } from './world/bus-stops.ts';
import { WATERFRONT } from './world/downtown-waterfront.ts';
import { DOWNTOWN_SHOPS } from './world/downtown-shops.ts';
import { eastPreview } from './world/east-island';
import { createFishing, fishingPrompts, MAX_CATCHES } from './gameplay/fishing.ts';
import { FISHING_SPOTS, fishingSpotAt } from './world/fishing-spots.ts';
import { LIGHTHOUSE } from './world/lighthouse.ts';
import { DOWNTOWN, downtownPreview, downtownPreviewCar } from './world/downtown.ts';
import { SKYLINE } from './world/skyline.ts';
import { PUBLIC_PARKING, parkingDriveSupport, parkingUpperSupport } from './world/public-parking.ts';
import { CIVIC } from './world/civic-square.ts';
import { PRISON } from './world/prison.ts';
import { CONSTRUCTION, constructionPreview } from './world/construction.ts';
import { FARM } from './world/farm.ts';
import { LIFEGUARD } from './world/lifeguard.ts';
import { MOTEL } from './world/motel.ts';
import { HOSPITAL } from './world/hospital.ts';
import { PORTSIDE } from './world/portside.ts';
import { WIND_FARM } from './world/wind-farm.ts';
import { insideQuarryPit, QUARRY, quarryDriveSupport, quarryHeightAt, quarryUpperSupport } from './world/quarry.ts';
import { COAST_GUARD, insideCoastGuardGrounds } from './world/coast-guard.ts';
import { VILLAGE } from './world/village.ts';
import { COURTHOUSE, insideCruiserYard } from './world/courthouse.ts';
import { insidePalmRidge, PALM_RIDGE, palmRidgeDriveSupport, palmRidgeHeightAt, palmRidgeUpperSupport } from './world/palm-ridge.ts';
import { insideReservoir, insideReservoirWater, onReservoirDam, RESERVOIR, RESERVOIR_SWIM_CENTER_Y, reservoirDriveSupport, reservoirHeightAt, reservoirUpperSupport } from './world/reservoir.ts';
import { MOTEL_SUITE_POINTS } from './world/island-interiors.ts';
import { AIRPORT, AIRPORT_MARKINGS, intersectsAirport } from './world/airport.ts';
import { FULL_TANK, confirmFuel, fuelStatus, quoteFuel } from './gameplay/fuel.ts';
import type { FuelQuote } from './gameplay/fuel.ts';
import { FUEL_BAY, FUEL_BAY_MARKS, isAtFuelBay } from './world/fuel-station.ts';
import { createFuelView } from './ui/fuel.ts';
import { DEALER_OFFERS } from './gameplay/dealership.ts';
import type { DealerModel } from './gameplay/dealership.ts';
import { DEALERSHIP, DEALER_BOXES, DEALER_SHOWROOM_BOXES, DEALER_DISPLAYS, DEALER_WALKWAY } from './world/dealership.ts';
import { createDealerView } from './ui/dealership.ts';
import { parkedRoutineIsHidden, retailRoutineGap, routineFor } from './gameplay/daily-routines.ts';
import type { LightPhase } from './rendering/day-night.ts';
import type { Point } from './world/island.ts';
import { createMapModes } from './editor/modes.ts';
import { createMapPreparation } from './world/map-preparation.ts';
import type { TileRequest } from './world/map-preparation-kernel.ts';
import { createLoadingSplash } from './ui/loading-splash.ts';
import { createPerformanceTrace } from './profiling/trace.ts';
import type { PerformanceTrace } from './profiling/trace.ts';
import { createNpcStressBenchmark, NPC_STRESS_CENTER, NPC_STRESS_MODE } from './profiling/npc-stress.ts';
import { createVehicleStressBenchmark, vehicleStressCamera, VEHICLE_STRESS_CENTER, VEHICLE_STRESS_MODE } from './profiling/vehicle-stress.ts';
import { createResolutionBenchmark, RESOLUTION_MODE, UPSCALING_DRIVE_MODE, GROUND_COMPARISON_MODE } from './profiling/resolution.ts';
import { resolutionDriveControls, RESOLUTION_DRIVE_MODE, groundDriveCar, GROUND_DRIVE_TARGET_MPS } from './profiling/resolution-route.ts';
import { DEFAULT_GROUND_VARIANT, parseGroundVariant } from './rendering/ground-maps.ts';
import { createPerformancePanel } from './debug/performance.ts';
import { movementAxes } from './input/movement.ts';
import { combinedLift } from './input/touch-mode.ts';
import { createTouchControls, createTouchFullscreen, createTouchPause } from './ui/touch-controls.ts';
import { version as gameVersion } from '../package.json';
import { AUDIO_SETTINGS_KEY, DEFAULT_AUDIO, SAVE_KEY, SAVE_VERSION, createLocalSave,
  readAudioSettings, writeAudioSettings } from './gameplay/local-save.ts';
import type { SavedAudio, SavedPlace, SavedProgress } from './gameplay/local-save.ts';
import { createPauseMenu } from './ui/pause-menu.ts';
import { createAtmosphereClock, createPauseGate } from './gameplay/session-atmosphere.ts';
import { ambienceLevels } from './gameplay/ambience.ts';
import { createGarage, GARAGE_VEHICLE_ID, PAINTS, SERVICE_PRICES } from './gameplay/workshop.ts';
import { WORKSHOP, WORKSHOP_BOXES } from './world/workshop.ts';
import { createWorkshopView } from './ui/workshop.ts';
import type { WorkshopAction } from './ui/workshop.ts';
import type { Paint } from './gameplay/workshop.ts';
import { createFixedAmbientScenes } from './gameplay/ambient-scenes.ts';
import { FIXED_AMBIENT_SITES } from './world/ambient-scenes.ts';
import { CAFE_RETAIL, DOWNTOWN_RETAIL, ISLAND_RETAIL } from './gameplay/island-retail.ts';
import { CAFE_PATIO, overlapsRetail, ROADSIDE_FIXTURES } from './world/retail-fixtures.ts';
import { createRetailCast, createRetailClock, sampleRetail } from './gameplay/retail.ts';
import type { RetailSite } from './gameplay/retail.ts';
import { CAFE_SHELTER_INSPECTION_START, createCafeShelter, mountCafeGuests } from './gameplay/cafe-shelter.ts';
import { sampleAngler } from './gameplay/angler.ts';
import type { AnglerSample } from './gameplay/angler.ts';
import { ANGLER_SITE, ANGLER_INSPECTION_START, ORANGE_SITE, ORANGE_INSPECTION_START } from './world/neighborhood-sites.ts';
import { createOrangeSpill, orangeMessage } from './gameplay/oranges.ts';
import { createOffscreenEvent, createRoadsideBreakdown } from './gameplay/breakdown.ts';
import { BREAKDOWN_BASE, BREAKDOWN_INSPECTION_SITE, BREAKDOWN_INSPECTION_START,
  BREAKDOWN_SITES, BREAKDOWN_SIZE, breakdownPlacement } from './world/breakdown-sites.ts';
import { createInteriorSession } from './gameplay/interior-session.ts';
import { nearestEntrance } from './world/interiors.ts';
import type { Interior } from './world/interiors.ts';
import { getIslandInterior, ISLAND_INTERIOR_DOORS, ISLAND_INTERIORS } from './world/island-interiors.ts';
import { createVehicleJobs, JOB_OFFER_RADIUS } from './gameplay/vehicle-jobs.ts';
import { islandVehicleJobs } from './world/vehicle-jobs.ts';
import { createDeliveries } from './gameplay/deliveries.ts';
import { createDeliveryView } from './ui/delivery.ts';
import { ISLAND_DELIVERIES } from './world/deliveries.ts';
import { createWallet } from './gameplay/wallet.ts';
import { createWalletView } from './ui/wallet.ts';
import { createPolice, POLICE_FOOTPRINT } from './police/index.ts';
import { createAudioSession, propImpactMaterial } from './audio/index.ts';
import type { AudioSession, TireSurface } from './audio/index.ts';
import { createWantedView } from './ui/wanted.ts';
import { createPlayerHealth, impactHealthCost } from './player/health.ts';
import { createPlayerKnockdown } from './player/knockdown.ts';
import { createHealthView } from './ui/health.ts';
import { AIM_PACE, createCombatSession, pointerHeading, touchAimTarget } from './combat/index.ts';
import { createCombatInput } from './input/combat.ts';
import { createCombatView } from './ui/combat.ts';
import { chooseDayNight, sampleDayNight } from './rendering/day-night.ts';
import { createWildlife, WILDLIFE_START } from './wildlife/index';
import { createVehicleTransfer } from './vehicles/transfer';
import type { TransferPoint, TransferVehicle } from './vehicles/transfer';
import { createFlightSession } from './vehicles/flight-session';
import type { AirframeConfig } from './vehicles/flight-session';
import { stepPlane } from './vehicles/plane';
import { PLANE, PLANE_ID, PLANE_SCALE, PLANE_APPROACH, PLANE_SPAWN, PLANE_RUNWAY,
  RUNWAY_MARKINGS, runwayAt, intersectsRunway } from './world/runway';
import { AIRCRAFT_GROUND } from './vehicles/aircraft';
import { HELICOPTER, HELICOPTER_ID, HELICOPTER_SCALE, HELICOPTER_SPAWN, HELICOPTER_APPROACH,
  HELIPADS, HELIPAD_MARKINGS, intersectsHelipad } from './world/helipad';
import { createResidents, getResidentPaths, getResidentReactionInspection, DRIVER_PULL_SECONDS, RESIDENT_HALF_HEIGHT, RESIDENT_RADIUS } from './pedestrians/index';
import type { ResidentMotion, ResidentVehicleHazard } from './pedestrians/index';
import { initializeApplication, startFrameLoop, createSessionLifecycle, createFixedStepClock, PHYSICS_STEP_SECONDS, MAX_FIXED_STEPS_PER_FRAME } from './core/index';
import type { PhysicsPose, StaticTriangleMesh } from './core/index';
import { createPropSites } from './world/props';
import { canEvictProp, isPropInView, propHomeOccupied, propImpactSoundSpeed,
  propLampOn, wantsProp } from './props/policy.ts';
import { createStreetLightSites } from './world/street-lights';
import { createLocalTraffic, getBusInspection, getJunctionInspection, getSignalInspection, getTakeoverInspection, getTaxiInspection, getTrafficReactionInspection, getTrafficNavigation } from './traffic/residency';
import { createPropRegistry } from './props/index';
import { loadAssetRegistry } from './assets/index';
import type { AssetRegistry } from './assets/index';
import { initializePhysicsDependency, createPhysicsSimulation } from './physics/index';
import { checkRenderingDependency, smokeRenderingBackend, createMainScene, createCameraHeading, DEFAULT_WALKING_CAMERA } from './rendering/index';
import { combineCameraOrbit, createCameraLens } from './rendering/camera.ts';
import type { VehicleHitbox } from './rendering/index';
import { buildMinimapImage, createMinimap, createStartupView } from './ui/index';
import { createCloudTransitionView } from './ui/cloud-transition.ts';
import { resolveTeleportPoint } from './gameplay/teleport.ts';
import './debug/zoom.css';
import { createCameraZoomControls, DEFAULT_CAMERA_ZOOM, fitDebugZoom } from './debug/zoom.ts';
import { createDebugOverlay } from './debug/index';
import { authoredArrowPaths, buildArrowGeometry } from './debug/traffic-arrows';
import { createChunkOverview } from './debug/chunks';
import './debug/chunks.css';
import { routeMovement, BENCHMARK_ROUTE_STEPS } from './profiling/index';
import { createRealLoadBenchmark } from './profiling/real-load.ts';
import { createKeyboardInput } from './input/index';
import { createWalkingController, PLAYER_HALF_EXTENTS, SWIM_CENTER_Y } from './player/index';
import { createBenchSitting } from './player/bench-sitting.ts';
import { createBenchSeats } from './world/bench-seats.ts';
import { createWorldDefinition, createWorldContext, createTileStreamer, capTileRelevance, fitCollisionFootprints } from './world/index';
import { BRIDGES, DOCK_SPAWN, buildIslandMesh, DISTRICT_BUILDINGS, getIslandMapLayers, HARBOR, ISLAND_BOUNDS, ISLAND_SPAWN, ISLAND_TILE_SIZE, isInsideBuildingSolid, sampleIsland, surfaceAt, curbHeightAt, TOWN } from './world/island';
import { isSwimmableAt, originalWorldSource, pickLayer, requireCapability } from './world/world-source.ts';
import type { TileMeshPhase } from './world/island';
import type { Bounds } from './world/island';
import { createVegetationPlanner, getPlantTrunks } from './world/vegetation';
import { AMBULANCE, CRUISER, CRUISER_ID, createParkingPlan, LAND_CARS } from './world/parking';
import type { ParkingSite } from './world/parking';
import { createVehicleInstance, explosionPlayerDamage } from './vehicles/index';
import { VEHICLE_DRIVER, VEHICLE_ENTRY_RADIUS, vehicleExitCandidates } from './vehicles/interaction';
import { motorcycleLean } from './vehicles/motorcycle';
import {
  chargeVehicleControllerFuel, createVehicleController,
  resetVehicleControllerMotion, setVehicleControllerFuel,
  stepVehicleController, syncVehicleController,
} from './vehicles/controller.ts';
import type { VehicleControllerState } from './vehicles/controller.ts';
import { vehicleDefinitionFor } from './vehicles/definitions.ts';
import { isSwimmingWater, isSwimmingShore } from './world/swimming';
import { BOAT_BOARDING, BOAT_ID, CHARTER_BOAT, CHARTER_BOAT_ID, JET_SKI_ID, JET_SKI_SITE, PATROL_BOAT, PATROL_BOAT_ID, PUBLIC_BOAT, RESERVOIR_BOAT, RESERVOIR_BOAT_ID, WATER_LIMITS, canDockBoat, canLeaveBoat, type BoatSite } from './world/boating';
import { CHARTER_BOXES, CHARTER_PIER } from './world/charter-pier.ts';
import { applyJetSkiAction, applyMarinaAction, type MarinaAction, type MarinaCharter } from './gameplay/marina-charter.ts';
import { createMarinaCharterView } from './ui/marina-charter.ts';
import { applyMotelPurchase, sleepAdvance } from './gameplay/motel.ts';
import { createMotelView } from './ui/motel.ts';
import { applyDeathSettlement, applyTreatment } from './gameplay/hospital.ts';
import { applyArrestSettlement } from './gameplay/arrest.ts';
import { AMBULANCE_HOME, AMBULANCE_ID, EMERGENCY_CALLS } from './world/emergency.ts';
import { createEmergencyCalls } from './gameplay/emergency.ts';
import { createHospitalView } from './ui/hospital.ts';
import { createGoldenPalms, GOLDEN_PALMS } from './gameplay/golden-palms.ts';
import { createMarket, marketSchedule, sampleMarketCast, MARKET_VENDORS } from './gameplay/market.ts';
import { insideMarketFootprint, MARKET, MARKET_STALLS, MARKET_TRUCKS } from './world/market.ts';
import { createMarketView } from './ui/market.ts';
import { sampleWheelGround, surfaceWithParking } from './vehicles/driving-traction';
import { createSceneryPlan, scenerySolidBoxes } from './world/scenery';
import { createAmbientSelector, createAmbientSites } from './world/ambient';
import { DEFAULT_QUALITY, parseQualityTier, qualityLabel, QUALITY_SETTINGS, QUALITY_SETTINGS_KEY, readGraphicsQuality, saveGraphicsQuality, PUDDLE_REFLECTIONS_KEY, readPuddleReflections, savePuddleReflections, WIREFRAME_VIEW_KEY, readWireframeView, saveWireframeView } from './quality/index';
import type { QualityTier } from './quality/index';
import { createAudioControls } from './ui/audio';
import './style.css';

// R032: composition root wires ports; engine implementation stays in its adapter.
async function start(): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status');
  const host = document.querySelector<HTMLElement>('#world-view');
  if (!status || !host) throw new Error('Missing application mount.');
  const view = createStartupView(status);
  const query = new URLSearchParams(location.search);
  const upscalingDrive = query.get('profile') === UPSCALING_DRIVE_MODE;
  const groundComparison = query.get('profile') === GROUND_COMPARISON_MODE;
  const resolutionDrive = groundComparison || upscalingDrive || query.get('profile') === RESOLUTION_DRIVE_MODE;
  const driveSpawn = groundComparison ? groundDriveCar : downtownPreviewCar;
  const resolutionMode = resolutionDrive || query.get('profile') === RESOLUTION_MODE;
  const npcStressMode = query.get('profile') === NPC_STRESS_MODE;
  const npcStressDetail = query.get('npc-geometry') === 'far' ? 'far' : 'near';
  const vehicleStressMode = query.get('profile') === VEHICLE_STRESS_MODE;
  const rainComparisonMode = query.get('profile') === RAIN_COMPARISON_MODE;
  const oceanComparisonMode = query.get('profile') === OCEAN_COMPARISON_MODE;
  const fixedDiagnostic = resolutionMode || npcStressMode || vehicleStressMode || rainComparisonMode || oceanComparisonMode;
  if (fixedDiagnostic) {
    // These are isolated diagnostics, not combinations of preview flags.
    for (const key of [...query.keys()]) {
      if (key !== 'profile' && key !== 'backend' && !(npcStressMode && key === 'npc-geometry') && !(rainComparisonMode && key === 'reflections')) query.delete(key);
    }
  }
  const developerMenu = document.querySelector<HTMLDetailsElement>('#developer-menu');
  if (developerMenu && (query.get('inspect') === '1' || query.has('smoke'))) developerMenu.open = true;
  let hidden = false;
  let destroyed = false;
  let ready = false;
  let transition = 0;
  const tileSize = ISLAND_TILE_SIZE;
  const routeBenchmark = query.get('profile') === 'benchmark';
  // P2: the route benchmark measures the live world, so only the isolated
  // diagnostics count as benchmark-like (systems disabled).
  const benchmarkLike = fixedDiagnostic;
  const worldDefinition = createWorldDefinition({ id: 'main-exterior', revision: 6,
    seed: 'island-v1', tileSize });
  // F147 shared contract: the original runtime consumes the same
  // WorldSource systems as custom-map play (layers, local water,
  // readiness, map, capabilities) instead of authored queries directly.
  const worldSource = originalWorldSource(worldDefinition.revision);
  const inspectionStart = query.get('inspect') === '1' ? query.get('start') : null;
  const cafeShelterInspection = inspectionStart === 'cafe-shelter';
  const anglerInspection = inspectionStart === 'angler';
  const orangeInspection = inspectionStart === 'oranges';
  const breakdownInspection = inspectionStart === 'breakdown';
  const inspectFuel = query.get('inspect') === '1' && query.get('fuel') === '1';
  const fuelInspection = inspectionStart === 'fuel' && inspectFuel;
  const previewFuelApproach = fuelInspection && query.get('fuel-approach') === '1';
  const previewFuelVan = fuelInspection && query.get('fuel-vehicle') === 'delivery-van';
  const fuelPreviewX = FUEL_BAY.x + (previewFuelVan ? 3.2 : 0);
  const fuelPreviewZ = FUEL_BAY.z - (previewFuelApproach ? 4.8 : 0);
  const eastInspection = inspectionStart !== null && Object.hasOwn(eastPreview, inspectionStart);
  const eastDriveInspection = inspectionStart === 'east-drive';
  const downtownDriveInspection = resolutionDrive || inspectionStart === 'downtown-drive';
  const downtownInspection = inspectionStart !== null && Object.hasOwn(downtownPreview,inspectionStart);
  const downtownOverview = inspectionStart === 'downtown' && query.get('overview') === '1';
  const inspectionBridge = BRIDGES.find(bridge => bridge.id === inspectionStart);
  const inspectionBuilding = DISTRICT_BUILDINGS.find(plot => plot.id === inspectionStart);
  const skylineInspection = inspectionStart === 'skyline' || inspectionStart === 'skyline-street'
    || inspectionStart === 'skyline-approach' || inspectionStart === 'skyline-rear';
  const skylineOverview = inspectionStart === 'skyline' && query.get('overview') === '1';
  const prisonOverview = inspectionStart === 'prison' && query.get('overview') === '1';
  const parkingInspection = inspectionStart === 'parking-deck' || inspectionStart === 'parking-walk' || inspectionStart === 'parking-drive';
  const parkingOverview = inspectionStart === 'parking-deck' && query.get('overview') === '1';
  const parkingDriveInspection = inspectionStart === 'parking-drive';
  const waterfrontStart = inspectionStart === 'waterfront' ? WATERFRONT.preview.shore
    : inspectionStart === 'sunset-lookout' ? WATERFRONT.preview.pier
    : inspectionStart === 'waterfront-path' ? WATERFRONT.preview.path : undefined;
  const waterfrontOverview = inspectionStart === 'waterfront' && query.get('overview') === '1';
  const civicInspection = inspectionStart === 'civic-square' || inspectionStart === 'pocket-park';
  const civicOverview = inspectionStart === 'civic-square' && query.get('overview') === '1';
  const courthouseOverview = inspectionStart === 'courthouse' && query.get('overview') === '1';
  const palmRidgeOverview = inspectionStart === 'palm-ridge' && query.get('overview') === '1';
  const reservoirOverview = inspectionStart === 'reservoir' && query.get('overview') === '1';
  const reservoirInspection = inspectionStart === 'reservoir'
    || inspectionStart === 'reservoir-dam' || inspectionStart === 'reservoir-jetty';
  // Authored non-flat ground (F123 pit, F127 hill, F128 reservoir):
  // spawn, save, teleport and landing probes share the analytic
  // support height.
  const elevatedGroundAt = (point: { x: number; z: number }): number | undefined =>
    insideQuarryPit(point) ? quarryHeightAt(point)
      : insidePalmRidge(point) ? palmRidgeHeightAt(point)
      : insideReservoir(point) && !insideReservoirWater(point)
        ? reservoirHeightAt(point) : undefined;
  const swimCenterYAt = (point: { x: number; z: number }): number => {
    const volume = worldSource.waterAt(point);
    // Sea centre .35, local reservoir/quarry water .48 (authored values).
    return !volume || volume.level === 0 ? SWIM_CENTER_Y
      : volume.level + (RESERVOIR_SWIM_CENTER_Y - RESERVOIR.waterY);
  };
  const includeScenery = query.get('overview') !== '1'
    && !(query.get('inspect') === '1' && query.get('scenery') === 'original');
  const routinesEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || query.get('routines') === '1');
  const parking = includeScenery ? createParkingPlan(worldDefinition.seed) : null;
  let plannedNightParking: ReturnType<typeof createParkingPlan>['overnight'] | undefined;
  const jobRoutes = parking ? islandVehicleJobs(parking.sites) : [];
  const previewCar = query.get('inspect') === '1' ? query.get('car') ?? (inspectionStart === 'motorcycle' ? 'parked:11' : 'parked:6') : 'parked:6';
  const parkingPreview = parking?.sites.find(site => site.id === previewCar)
    ?? parking?.sites.find(site => site.id === 'parked:6');
  const flightEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || inspectionStart === 'helicopter' || inspectionStart === 'plane'
    || inspectionStart === 'airport' || inspectionStart === 'coast-guard');
  const airframes: readonly AirframeConfig[] = flightEnabled ? [{
    id: HELICOPTER_ID, name: 'helicopter', definition: HELICOPTER, origin: HELICOPTER_SPAWN, scale: HELICOPTER_SCALE,
    controls: 'Space rise · Shift descend · W/S move · A/D turn', landingHint: 'Land on clear ground to exit',
  }, {
    id: 'air:coast-guard-helicopter', name: 'coast guard helicopter',
    definition: HELICOPTER,
    origin: { ...COAST_GUARD.pad, y: HELICOPTER_SPAWN.y, yaw: 0, speed: 0,
      verticalSpeed: 0, grounded: true },
    scale: HELICOPTER_SCALE,
    controls: 'Space rise · Shift descend · W/S move · A/D turn', landingHint: 'Land on clear ground to exit',
  }, {
    id: PLANE_ID, name: 'plane', definition: PLANE, origin: PLANE_SPAWN, scale: PLANE_SCALE,
    controls: 'W throttle · S slow · Space climb · Shift descend · A/D steer',
    landingHint: 'Line up with RWY, slow down and land to exit',
    step: (state, input, dt, { canMoveTo }) => stepPlane(state, input, dt, {
      runwayYaw: PLANE_RUNWAY.yaw,
      runwayAt(x,z) {
        const height = runwayAt(x,z);
        return height === null ? null : height + AIRCRAFT_GROUND;
      },
      canMoveTo,
    }),
  }] : [];
  let playerSpawn: { x: number; y: number; z: number } = ISLAND_SPAWN;
  const signalInspection = inspectionStart === 'downtown-signals' ? 'downtown' : inspectionStart === 'signals';
  const junctionInspection = signalInspection ? getSignalInspection(signalInspection) : inspectionStart === 'junction' ? getJunctionInspection() : null;
  const busInspection = inspectionStart === 'bus-downtown' ? 'downtown' : inspectionStart === 'bus-boulevard' ? 'boulevard' : null;
  const taxiInspection = inspectionStart === 'taxi';
  const takeoverInspection = inspectionStart === 'takeover';
  const trafficReactionInspection = inspectionStart === 'traffic-reactions';
  const takeoverPreview = takeoverInspection ? getTakeoverInspection() : undefined;
  const witnessPath=inspectionStart==='police-witness' ? getResidentPaths().find(path=>String(path.id)==='40') : undefined;
  const reactionInspection = inspectionStart === 'pedestrian-reactions' ? getResidentReactionInspection()
    : witnessPath && parkingPreview ? {path:witnessPath,progress:46,player:parkingPreview.approach} : undefined;
  const streetReactionPreview = query.get('inspect') === '1' && inspectionStart === 'pedestrian-reactions'
    ? query.get('street-reaction') : null;
  if (trafficReactionInspection) {
    playerSpawn = { ...getTrafficReactionInspection().player, y: ISLAND_SPAWN.y };
  } else if (busInspection) {
    playerSpawn = { ...getBusInspection(busInspection).player, y: ISLAND_SPAWN.y };
  } else if (taxiInspection) {
    playerSpawn = { ...getTaxiInspection().player, y: ISLAND_SPAWN.y };
  } else if (takeoverPreview) {
    playerSpawn = { ...takeoverPreview.player, y: ISLAND_SPAWN.y };
  } else if (reactionInspection) {
    playerSpawn = { ...reactionInspection.player, y: ISLAND_SPAWN.y };
  } else if (junctionInspection) {
    playerSpawn = { x: junctionInspection.player.x, y: ISLAND_SPAWN.y, z: junctionInspection.player.z };
  } else if (inspectionBridge) {
    playerSpawn = { x: inspectionBridge.from.x + (inspectionBridge.id === 'west' ? 8 : -8),
      y: ISLAND_SPAWN.y, z: inspectionBridge.from.z };
  } else if (eastDriveInspection) {
    playerSpawn = { x: 407, z: -136.9, y: ISLAND_SPAWN.y };
  } else if (downtownDriveInspection) {
    playerSpawn = { x: driveSpawn.x, z: driveSpawn.z+2.55, y: ISLAND_SPAWN.y };
  } else if (inspectionStart && downtownInspection) {
    playerSpawn = { ...downtownPreview[inspectionStart]!, y: ISLAND_SPAWN.y };
  } else if (inspectionStart && eastInspection) {
    playerSpawn = { ...eastPreview[inspectionStart]!, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'harbor') {
    playerSpawn = HARBOR.inspectionSpawn;
  } else if (inspectionStart === 'helicopter' && flightEnabled) {
    playerSpawn = { ...HELICOPTER_APPROACH, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'plane' && flightEnabled) {
    playerSpawn = { ...PLANE_APPROACH, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'boat') {
    playerSpawn = { ...BOAT_BOARDING, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'dock') {
    playerSpawn = DOCK_SPAWN;
  } else if (skylineInspection) {
    const spot=inspectionStart==='skyline-rear'?SKYLINE.preview.rear
      : inspectionStart==='skyline-street'?SKYLINE.preview.street
      : inspectionStart==='skyline-approach'?SKYLINE.preview.arrival:SKYLINE.preview.frontage;
    playerSpawn={...spot,y:ISLAND_SPAWN.y};
  } else if (parkingInspection) {
    const spot=parkingDriveInspection ? {x:PUBLIC_PARKING.car.x-2,z:PUBLIC_PARKING.car.z}
      : inspectionStart==='parking-walk' ? PUBLIC_PARKING.walk : {x:PUBLIC_PARKING.bounds.min.x+9,z:PUBLIC_PARKING.n-6};
    playerSpawn={...spot,y:ISLAND_SPAWN.y};
  } else if (waterfrontStart) {
    playerSpawn = { ...waterfrontStart, y: ISLAND_SPAWN.y };
  } else if (civicInspection) {
    playerSpawn = { ...(inspectionStart === 'pocket-park' ? CIVIC.preview.park : CIVIC.preview.square), y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'bench') {
    // In front of a civic fountain bench, inside the sit prompt range.
    const bench = CIVIC.furniture.find(item => item.id === 'civic:fountain-bench-0')!;
    playerSpawn = { x: bench.position.x + Math.sin(bench.yaw), y: ISLAND_SPAWN.y,
      z: bench.position.z + Math.cos(bench.yaw) };
  } else if (inspectionStart && Object.hasOwn(constructionPreview, inspectionStart)) {
    playerSpawn = { ...constructionPreview[inspectionStart]!, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'farm') {
    playerSpawn = { ...FARM.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'lifeguard') {
    playerSpawn = { ...LIFEGUARD.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'motel') {
    playerSpawn = { ...MOTEL.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'hospital') {
    playerSpawn = { ...HOSPITAL.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'portside') {
    playerSpawn = { ...PORTSIDE.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'wind-farm') {
    playerSpawn = { ...WIND_FARM.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'quarry') {
    playerSpawn = { ...QUARRY.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'coast-guard') {
    playerSpawn = { ...COAST_GUARD.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'village') {
    playerSpawn = { ...VILLAGE.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'courthouse') {
    playerSpawn = { ...COURTHOUSE.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'courthouse-yard') {
    playerSpawn = { ...COURTHOUSE.previewYard, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'palm-ridge') {
    playerSpawn = { ...PALM_RIDGE.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'palm-ridge-summit') {
    playerSpawn = { ...PALM_RIDGE.previewSummit,
      y: PALM_RIDGE.deck.y + ISLAND_SPAWN.y };
  } else if (inspectionStart === 'reservoir') {
    playerSpawn = { ...RESERVOIR.preview, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'reservoir-dam') {
    playerSpawn = { ...RESERVOIR.previewDam,
      y: reservoirHeightAt(RESERVOIR.previewDam) + ISLAND_SPAWN.y };
  } else if (inspectionStart === 'reservoir-jetty') {
    playerSpawn = { ...RESERVOIR.previewJetty,
      y: RESERVOIR.jetty.y + ISLAND_SPAWN.y };
  } else if (inspectionStart === 'emergency') {
    playerSpawn = { x: HOSPITAL.ambulance.x - 2.2, z: HOSPITAL.ambulance.z, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'prison' || inspectionStart === 'prison-yard') {
    playerSpawn = { ...(inspectionStart === 'prison' ? PRISON.entry : PRISON.yard), y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'airport') {
    playerSpawn = { ...AIRPORT.entry, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'lighthouse') {
    playerSpawn = { ...LIGHTHOUSE.entry, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'quay') {
    const x = HARBOR.innerEast;
    playerSpawn = { x, y: ISLAND_SPAWN.y, z: sampleIsland(x).bay + 2.4 };
  } else if (inspectionStart === 'pedestrians') {
    playerSpawn = { x: 7, y: ISLAND_SPAWN.y, z: sampleIsland(7).spine + 14 };
  } else if (inspectionStart === 'vehicle-job' && query.get('missions') === '1' && jobRoutes[0]) {
    playerSpawn = { ...jobRoutes[0].offer,y:ISLAND_SPAWN.y };
  } else if (inspectionStart === 'delivery' && query.get('missions') === '1') {
    playerSpawn = { ...ISLAND_DELIVERIES[0]!.pickup, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'crossing') {
    const x = 218;
    playerSpawn = { x, y: ISLAND_SPAWN.y, z: sampleIsland(x).spine - 16 };
  } else if (inspectionStart === 'props' && parkingPreview) {
    const p=parkingPreview.pose;
    playerSpawn={x:p.position[0]+Math.cos(p.yaw)*2,y:ISLAND_SPAWN.y,z:p.position[2]-Math.sin(p.yaw)*2};
  } else if ((inspectionStart === 'parking' || inspectionStart === 'motorcycle') && parkingPreview) {
    playerSpawn = { ...parkingPreview.approach, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'wildlife') {
    playerSpawn = { ...WILDLIFE_START, y: ISLAND_SPAWN.y };
  } else if (inspectionStart === 'beach') {
    const x = 285;
    playerSpawn = { x, y: ISLAND_SPAWN.y, z: sampleIsland(x).ocean - 8 };
  } else if (inspectionBuilding) {
    const [left, right] = inspectionBuilding.approach;
    if (left && right) playerSpawn = { x: (left.x + right.x) / 2, y: ISLAND_SPAWN.y, z: (left.z + right.z) / 2 };
  }
  if (routinesEnabled && inspectionStart === 'routine-parking') {
    playerSpawn = { x: 254, z: -64, y: ISLAND_SPAWN.y };
  }
  const doorInspection = ISLAND_INTERIOR_DOORS.find(room => inspectionStart === 'door-' + room.id);
  if (doorInspection) playerSpawn = { ...doorInspection.entrance, y: ISLAND_SPAWN.y };
  const fixtureInspection = query.get('retail') === '1' ? ROADSIDE_FIXTURES.find(f => f.id === inspectionStart) : undefined;
  if (fixtureInspection) playerSpawn = { x: fixtureInspection.anchor.x, y: ISLAND_SPAWN.y, z: fixtureInspection.anchor.z + 3 };
  if (breakdownInspection) playerSpawn = { ...BREAKDOWN_INSPECTION_START, y: ISLAND_SPAWN.y };
  if (orangeInspection) playerSpawn = { ...ORANGE_INSPECTION_START, y: ISLAND_SPAWN.y };
  if (anglerInspection) playerSpawn = { ...ANGLER_INSPECTION_START, y: ISLAND_SPAWN.y };
  if (cafeShelterInspection) playerSpawn = { ...CAFE_SHELTER_INSPECTION_START, y: ISLAND_SPAWN.y };
  const ambientInspection = query.get('inspect') === '1' && query.get('street-life') === '1';
  const inspectAmbientSite = ambientInspection ? FIXED_AMBIENT_SITES.find(site => site.id === inspectionStart) : undefined;
  if (inspectAmbientSite) {
    playerSpawn = { x: inspectAmbientSite.anchor.x, y: ISLAND_SPAWN.y, z: inspectAmbientSite.anchor.z + 3.2 };
  }
  if (fuelInspection) playerSpawn = { x: fuelPreviewX + (previewFuelVan ? -2 : 2), y: ISLAND_SPAWN.y, z: fuelPreviewZ };
  if (inspectionStart === 'dealer') {
    const start = query.get('dealer-view') === 'gate' ? {x:DEALERSHIP.gate.x,z:DEALERSHIP.gate.z-.8}
      : query.get('dealer-view') === 'entrance' ? {x:DEALERSHIP.entrance.x,z:DEALERSHIP.entrance.z-.8}
      : DEALERSHIP.approach;
    playerSpawn = { ...start, y: ISLAND_SPAWN.y };
  }
  const marinaInspection = inspectionStart === 'marina-charter';
  const motelInspection = inspectionStart === 'motel';
  const goldenPalmInspection = inspectionStart === 'golden-palm';
  const marketInspection = inspectionStart === 'market';
  if (goldenPalmInspection) playerSpawn = { x: GOLDEN_PALMS[7]!.x - 3, z: GOLDEN_PALMS[7]!.z, y: ISLAND_SPAWN.y };
  if (marketInspection) playerSpawn = { ...MARKET.preview, y: ISLAND_SPAWN.y };
  const hospitalInspection = inspectionStart === 'hospital' || inspectionStart === 'emergency';
  const motelOwnedInspection = query.get('inspect') === '1' && query.get('motel') === 'owned';
  if (marinaInspection) playerSpawn = { ...CHARTER_PIER.customer, y: ISLAND_SPAWN.y };
  const fishingInspection = inspectionStart === 'fishing';
  if (fishingInspection) playerSpawn={...FISHING_SPOTS[0]!.stand,y:ISLAND_SPAWN.y};
  if (rainComparisonMode) playerSpawn = { x: FUEL_BAY.x + 2.4, z: FUEL_BAY.z, y: ISLAND_SPAWN.y };
  if (resolutionMode && !resolutionDrive) playerSpawn = { ...downtownPreview['downtown-crossing']!, y: ISLAND_SPAWN.y };
  if (npcStressMode) playerSpawn = { ...NPC_STRESS_CENTER, y: ISLAND_SPAWN.y };
  if (vehicleStressMode) playerSpawn = { ...VEHICLE_STRESS_CENTER, y: ISLAND_SPAWN.y };
  if (oceanComparisonMode) playerSpawn = { ...oceanCamera(0), y: ISLAND_SPAWN.y };
  if (routeBenchmark) playerSpawn = { ...downtownPreview['downtown-crossing']!, y: ISLAND_SPAWN.y };
  const initialSpawn = playerSpawn;
  const vehicleCamera = vehicleStressMode ? vehicleStressCamera(host.clientWidth, host.clientHeight) : undefined;
  const npcCameraDistance = npcStressMode
    ? Math.max(DEFAULT_WALKING_CAMERA.distance, 31 * host.clientHeight / Math.max(1, host.clientWidth)) : 0;
  const overviewBounds = waterfrontOverview ? WATERFRONT.viewBounds : parkingOverview ? PUBLIC_PARKING.bounds : skylineOverview ? SKYLINE.viewBounds : civicOverview ? CIVIC.viewBounds : courthouseOverview ? COURTHOUSE.viewBounds : palmRidgeOverview ? PALM_RIDGE.viewBounds : reservoirOverview ? RESERVOIR.viewBounds : prisonOverview ? PRISON.viewBounds : downtownOverview ? DOWNTOWN.viewBounds : ISLAND_BOUNDS;
  const reviewMargin = 84;
  const overviewMeshBounds = waterfrontOverview || prisonOverview || downtownOverview || skylineOverview || civicOverview || courthouseOverview || palmRidgeOverview || reservoirOverview || parkingOverview ? {
    min: { x: overviewBounds.min.x-reviewMargin, z: overviewBounds.min.z-reviewMargin },
    max: { x: overviewBounds.max.x+reviewMargin, z: overviewBounds.max.z+reviewMargin },
  } : overviewBounds;
  const overview = query.get('overview') === '1' ? buildIslandMesh(overviewMeshBounds, downtownOverview || skylineOverview || civicOverview || courthouseOverview || palmRidgeOverview || reservoirOverview || parkingOverview || waterfrontOverview ? 'overview-detail' : 'overview', undefined, [], false, [], true, undefined, await prepareCatalogTileArt(overviewMeshBounds)) : undefined;
  let minimapImage: string | undefined;
  let assets: AssetRegistry;
  let props: ReturnType<typeof createPropRegistry>;
  const vegetationFor = overview ? null : createVegetationPlanner(worldDefinition.seed);
  const scenery = includeScenery ? createSceneryPlan(worldDefinition.seed) : null;
  const ambientSites = scenery && vegetationFor
    ? createAmbientSites(worldDefinition.seed, [...scenery.placements, ...(parking?.sites ?? [])], vegetationFor) : [];
    const economyEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || query.get('missions') === '1' || inspectFuel || fishingInspection || marinaInspection || motelInspection || query.get('motel') === '1' || hospitalInspection || query.get('hospital') === '1' || inspectionStart === 'courthouse' || inspectionStart === 'dealer' || goldenPalmInspection || marketInspection);
  const fuelEnabled = economyEnabled && (query.get('inspect') !== '1' || query.get('fuel') === '1');
  const neighborhoodEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || orangeInspection || anglerInspection);
  const breakdownEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || breakdownInspection);
  const combatEnabled=!overview && !benchmarkLike;
  // Existing fixed inspection/benchmark routes remain repeatable; the
  // benchmark keeps its traffic-free route unchanged.
  const policeEnabled = includeScenery && combatEnabled &&
    (query.get('inspect') !== '1' || query.get('police') === '1'
    || inspectionStart === 'coast-guard' || inspectionStart === 'courthouse');
  const trafficEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || query.get('routines') === '1' || inspectionStart === 'traffic' || trafficReactionInspection || inspectionStart === 'pedestrians' || junctionInspection !== null || busInspection !== null || taxiInspection || takeoverInspection || breakdownInspection);
  const signalsEnabled = trafficEnabled && (query.get('inspect') !== '1' || signalInspection !== false || busInspection !== null || query.get('signals') === '1');
  const residentsEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || query.get('routines') === '1' || inspectionStart === 'pedestrians' || reactionInspection !== undefined || takeoverInspection);
  const wildlifeEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || query.get('wildlife') === '1' || inspectionStart === 'wildlife' || inspectionStart === 'farm' || inspectionStart === 'lifeguard' ||
      (inspectionStart !== null && Object.hasOwn(constructionPreview,inspectionStart)));
  const weatherInspection = rainComparisonMode || routeBenchmark || query.get('inspect') === '1', weatherPreset = rainComparisonMode || routeBenchmark ? 'rain' : query.get('weather') ?? (cafeShelterInspection ? 'cycle' : null);
  const weatherEnabled = rainComparisonMode || !overview && !benchmarkLike &&
    (!weatherInspection || ['rain', 'ending', 'cycle', 'drying', 'storm', 'fog'].includes(weatherPreset ?? ''));
  const cafeShelterEnabled = includeScenery && weatherEnabled && (!weatherInspection || cafeShelterInspection);
  const dayNightClock = fixedDiagnostic || routeBenchmark ? chooseDayNight(new URLSearchParams('time=day&clock=run'), true, false)
    : chooseDayNight(query, query.get('inspect') === '1', benchmarkLike || Boolean(overview));
  const allowInteriors = !overview && !benchmarkLike &&
    (query.get('inspect') !== '1' || !!doorInspection || query.get('interiors') === '1' || motelInspection || motelOwnedInspection || inspectionStart === 'courthouse');
  const retailEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || query.get('retail') === '1');
  const fixedAmbientEnabled = includeScenery && !benchmarkLike &&
    (query.get('inspect') !== '1' || ambientInspection || inspectionStart === 'courthouse' || inspectionStart === 'palm-ridge' || inspectionStart === 'palm-ridge-summit' || reservoirInspection);
  const workshopEnabled = economyEnabled &&
    (query.get('inspect') !== '1' || query.get('workshop') === '1' || inspectionStart === 'dealer');
  const dealerEnabled = workshopEnabled && (query.get('inspect') !== '1' || inspectionStart === 'dealer' || query.get('dealer') === '1');
  const marinaEnabled = economyEnabled && (query.get('inspect') !== '1' || marinaInspection || query.get('marina') === '1');
  const motelEnabled = economyEnabled && (query.get('inspect') !== '1' || motelInspection || query.get('motel') === '1' || motelOwnedInspection);
  const hospitalEnabled = economyEnabled && (query.get('inspect') !== '1' || hospitalInspection || query.get('hospital') === '1');
  const fishingEnabled = includeScenery && !benchmarkLike && (query.get('inspect') !== '1' || fishingInspection || reservoirInspection);
  const landmarks = [
    ...(fishingEnabled ? FISHING_SPOTS.map(({stand})=>({...stand,label:'FSH' as const})) : []),
    ...(marinaEnabled ? [{ ...CHARTER_PIER.customer, label: 'M' as const },
      { ...JET_SKI_SITE.boarding, label: 'JS' as const }] : []),
    { ...LIGHTHOUSE.center, label: 'L' as const },
    { ...PRISON.center, label: 'P' as const },
    { ...FARM.center, label: 'FM' as const },
    ...CONSTRUCTION.map(site=>({...site.center,label:'CS' as const})),
    ...BUS_STOPS.map(({x,z})=>({x,z,label:'BS' as const})),
    { ...LIFEGUARD.center, label: 'LG' as const },
    ...(motelEnabled ? [{ ...MOTEL.center, label: 'MT' as const }] : []),
    ...(hospitalEnabled ? [{ ...HOSPITAL.center, label: 'HS' as const }] : []),
    { ...PORTSIDE.center, label: 'PW' as const },
    { ...WIND_FARM.center, label: 'WF' as const },
    { ...QUARRY.center, label: 'QY' as const },
    { ...COAST_GUARD.center, label: 'CG' as const },
    { ...VILLAGE.center, label: 'HV' as const },
    { ...COURTHOUSE.center, label: 'CH' as const },
    { ...PALM_RIDGE.center, label: 'PR' as const },
    { ...RESERVOIR.center, label: 'RS' as const },
    { x:PUBLIC_PARKING.bounds.min.x+12,z:PUBLIC_PARKING.deck.min.z+5,label:'PK' as const },
    { ...CIVIC.center, label: 'SQ' as const },
    { ...WATERFRONT.lookout, label: 'WP' as const },
    ...(fuelEnabled ? [{ x: FUEL_BAY.x, z: FUEL_BAY.z, label: 'G' as const }] : []),
    ...(workshopEnabled ? [{ ...WORKSHOP, label: 'W' as const }] : []),
    ...(dealerEnabled ? [{ ...DEALERSHIP.anchor, label: 'D' as const }] : []),
    ...(flightEnabled ? [...HELIPADS.map(p => ({ ...p, label: 'H' as const })),
      { ...AIRPORT.tower, label: 'A' as const }] : []),
    ...(allowInteriors ? ISLAND_INTERIORS.filter(room => room.id !== 'motel-suite').map(room => ({ ...room.entrance, label: room.id === CAFE_RETAIL.id ? 'C' as const : 'IN' as const })) : []),
    ...(allowInteriors ? DOWNTOWN_RETAIL.map(shop => ({ ...shop.anchor, label:'IN' as const })) : []),
    ...(retailEnabled ? ROADSIDE_FIXTURES.map(fixture => ({ ...fixture.anchor, label: 'F' as const })) : []),
  ];
  const inspection = query.get('inspect') === '1';
  const saveEnabled = economyEnabled && !routeBenchmark && (!inspection || query.get('save') === '1');
  const menuEnabled = !overview && !benchmarkLike && !routeBenchmark;
  const touchLayout = menuEnabled && window.matchMedia('(pointer: coarse)').matches;
  if (touchLayout) {
    host.classList.add('touch-game');
    if (inspection) host.dataset.touchInspect = 'true';
  }
  const storage = () => window.localStorage;
  const qualityKey = inspection ? QUALITY_SETTINGS_KEY + '.inspection' : QUALITY_SETTINGS_KEY;
  const useQualityStorage = !overview && !benchmarkLike && !routeBenchmark;
  const reflectionsKey = inspection ? PUDDLE_REFLECTIONS_KEY + '.inspection' : PUDDLE_REFLECTIONS_KEY;
  const requestedReflections = query.get('reflections');
  let puddleReflections = fixedDiagnostic ? requestedReflections === 'fast'
    : requestedReflections === 'off' ? false : requestedReflections === 'fast' ? true
      : !useQualityStorage || readPuddleReflections(storage, reflectionsKey);
  const wireframeKey = inspection ? WIREFRAME_VIEW_KEY + '.inspection' : WIREFRAME_VIEW_KEY;
  let wireframeView = query.get('wireframe') === '1' ? true
    : query.get('wireframe') === '0' ? false
      : useQualityStorage && readWireframeView(storage, wireframeKey);
  const requestedQuality = parseQualityTier(query.get('quality'));
  let qualityTier = fixedDiagnostic || routeBenchmark ? requestedQuality ?? 'high' as const : overview ? DEFAULT_QUALITY : requestedQuality ??
    (useQualityStorage ? readGraphicsQuality(storage, qualityKey) : DEFAULT_QUALITY);
  const saveKey = inspection ? SAVE_KEY + '.inspection' : SAVE_KEY;
  const audioKey = inspection ? AUDIO_SETTINGS_KEY + '.inspection' : AUDIO_SETTINGS_KEY;
  const localSave = saveEnabled ? createLocalSave(storage, saveKey) : null;
  let checkpoint = localSave?.load() ?? null;
  let audioSettings = saveEnabled ? readAudioSettings(storage, audioKey) : DEFAULT_AUDIO;
  const saveFeedback = document.createElement('p');
  saveFeedback.className = 'local-save-warning';
  saveFeedback.setAttribute('role','status');
  saveFeedback.hidden = true;
  if (menuEnabled) host.append(saveFeedback);
  const showSaveFeedback = (override?: string) => {
    const status = localSave?.status();
    const text = override ?? (status === 'unreadable' ? 'Saved progress could not be read. Auto-save is off until you reset progress in Settings.'
      : status === 'unavailable' ? 'Browser storage is unavailable. Progress may not survive a reload.' : '');
    if (saveFeedback.textContent !== text) saveFeedback.textContent = text;
    saveFeedback.hidden = !text;
    pauseMenu?.showStorageStatus(text);
  };
  const validPlace = (place: SavedPlace | null | undefined) => !!place &&
    place.worldRevision === worldDefinition.revision &&
    place.x >= worldSource.bounds.min.x && place.x < worldSource.bounds.max.x &&
    place.z >= worldSource.bounds.min.z && place.z < worldSource.bounds.max.z &&
    !worldSource.isWater(place) && !isInsideBuildingSolid(place, PLAYER_HALF_EXTENTS.x);
  const createPlaythrough = (saved = checkpoint) => {
    let saveDirty = false;
    const markSave = () => { if (saveEnabled) saveDirty = true; };
    const wallet = economyEnabled ? createWallet(saved?.balance, markSave) : null;
    const garage = wallet && workshopEnabled ? createGarage(wallet.spend) : null;
    if (saved?.garage) garage?.store(saved.garage.source, saved.garage);
    return {
      wallet, garage, fishCaught:saved?.fishCaught ?? 0, marinaCharter: saved?.marinaCharter ?? null as MarinaCharter | null, jetSkiRented: saved?.jetSkiRented === true, motelOwned: saved?.motelOwned === true || motelOwnedInspection, markSave, get dirty() { return saveDirty; }, clean() { saveDirty = false; },
      place: validPlace(saved?.place) ? saved!.place : null as SavedPlace | null,
      paints: new Map<string, Paint>(),
      health: !overview && !benchmarkLike ? createPlayerHealth() : null,
      deliveries: wallet ? createDeliveries(ISLAND_DELIVERIES, wallet.credit, saved?.completedDeliveries) : null,
      goldenPalms: wallet ? createGoldenPalms(wallet.credit, saved?.goldenPalms) : null,
      worldDay: saved?.worldDay ?? 0,
      emergency: wallet && hospitalEnabled ? createEmergencyCalls(EMERGENCY_CALLS, wallet.credit,
        { completed: saved?.emergencyCompleted, bestChain: saved?.emergencyBestChain }) : null,
      vehicleJobs: wallet && (query.get('inspect') !== '1' || inspectionStart === 'vehicle-job')
        ? createVehicleJobs(jobRoutes, wallet.credit, saved?.vehicleDeliveries) : null,
      stolen: new Set<string>(),
      daylight: 0,
      retail: createRetailClock(),
      // Outdoor weather time belongs to the playthrough, not to one
      // exterior session: entering an interior, dying or being
      // arrested recreates the exterior runtime and must resume the
      // same clock instead of restarting the weather schedule.
      atmosphereClock: createAtmosphereClock({
        inspecting: weatherInspection, preset: weatherPreset,
        enabled: weatherEnabled,
      }),
    };
  };
  let playthrough = createPlaythrough();
  function savePlaythrough(progress = playthrough) {
    if (!localSave || !progress.dirty || !progress.wallet) return;
    const next: SavedProgress = {
      version: SAVE_VERSION, place: progress.place, balance: progress.wallet.snapshot().balance,
      completedDeliveries: progress.deliveries?.snapshot().completed ?? [],
      vehicleDeliveries: progress.vehicleJobs?.snapshot().completed ?? 0,
      garage: progress.garage?.persistentSlot() ?? null,
      ...(progress.fishCaught ? {fishCaught:progress.fishCaught} : {}),
      ...(progress.marinaCharter ? { marinaCharter:progress.marinaCharter } : {}),
      ...(progress.jetSkiRented ? { jetSkiRented:true as const } : {}),
      ...(progress.motelOwned && !motelOwnedInspection ? { motelOwned:true as const } : {}),
      ...(progress.emergency?.snapshot().completed ? { emergencyCompleted:progress.emergency.snapshot().completed } : {}),
      ...(progress.emergency?.snapshot().bestChain ? { emergencyBestChain:progress.emergency.snapshot().bestChain } : {}),
      ...(progress.goldenPalms?.snapshot().collected.length ? { goldenPalms:progress.goldenPalms.snapshot().collected } : {}),
      ...(progress.worldDay ? { worldDay:progress.worldDay } : {}),
    };
    checkpoint = next; // Exit/Resume retain the live session even if browser storage fails.
    progress.clean();
    localSave.write(next);
    showSaveFeedback();
  }
  let paused = false, running = false, titleShown = false, restarting = false;
  type Runtime = { resetInput(): void; setPaused?(paused: boolean): void;
    setAudio?(settings: SavedAudio): void; setQuality?(tier: QualityTier): void; setPuddleReflections?(enabled: boolean): void; setWireframeView?(enabled: boolean): void; blocked?(): boolean; capturePlace?(): void };
  let runtime: Runtime | null = null;
  const setAudioSettings = (settings: SavedAudio) => {
    audioSettings = settings;
    if (saveEnabled) writeAudioSettings(storage, settings, audioKey);
    runtime?.setAudio?.(settings);
    pauseMenu?.sync(settings);
  };
  const mapPreparation = createMapPreparation();
  const startupSplash = menuEnabled && !inspection ? createLoadingSplash(host) : undefined;
  const usePreparedTiles = !benchmarkLike && query.get('tile-prep') !== 'sync';
  const mapModes = menuEnabled ? createMapModes({
    host,storage,assets:()=>assets,quality:()=>qualityTier,inspect:inspection,touch:touchLayout,forceWebGL:query.get('backend')==='webgl2',
    title(message) {
      titleShown=true;
      showSaveFeedback();
      pauseMenu?.showTitle();
      pauseMenu?.showTitleNotice(message);
    },
  }) : null;
  async function openMapMode() {
    if(!ready||hidden||destroyed||!mapModes||mapModes.active()||restarting)return;
    restarting=true;
    titleShown=true;
    pauseMenu?.showTitleNotice();
    await stopScene();
    restarting=false;
    if(hidden||destroyed)return;
    pauseMenu?.hideTitle();
    saveFeedback.hidden=true;
    await mapModes.city();
  }
  const launchHost = host;
  let launchOwnsPause = false;
  let launchMenu: ReturnType<typeof import('./ui/launch-menu.ts').createLaunchMenu> | undefined;
  let launchLoading = false;
  function openTestModes() {
    if (launchMenu) { launchMenu.open(); return; }
    if (launchLoading || destroyed) return;
    launchLoading = true;
    void import('./ui/launch-menu.ts').then(({ createLaunchMenu }) => {
      if (destroyed) return;
      launchMenu = createLaunchMenu(launchHost, () => ({
        east: Object.keys(eastPreview), downtown: Object.keys(downtownPreview), construction: Object.keys(constructionPreview),
        buildings: DISTRICT_BUILDINGS, doors: ISLAND_INTERIOR_DOORS, retail: ROADSIDE_FIXTURES, ambient: FIXED_AMBIENT_SITES,
        cars: (parking ?? createParkingPlan(worldDefinition.seed)).sites,
      }), open => {
        if (open) launchOwnsPause = running && !paused;
        if (!launchOwnsPause) return;
        paused = open;
        runtime?.resetInput();
        runtime?.setPaused?.(open);
        if (!open) launchOwnsPause = false;
      });
      launchMenu.open();
    }).catch(error => {
      console.warn('Could not open test modes:', error);
      window.alert('Could not open Test modes. Reload the page and try again.');
    }).finally(() => { launchLoading = false; });
  }
  const toolsLauncher = document.createElement('button');
  toolsLauncher.type = 'button';
  toolsLauncher.textContent = 'Test modes';
  toolsLauncher.addEventListener('click', openTestModes);
  developerMenu?.querySelector('.scene-controls')?.append(toolsLauncher);
  const setWireframeView = (enabled: boolean): void => {
    wireframeView = enabled;
    if (useQualityStorage) saveWireframeView(storage, enabled, wireframeKey);
    runtime?.setWireframeView?.(enabled);
    pauseMenu?.syncWireframe(enabled);
  };
  const wireframeKeydown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyV' || event.repeat || event.defaultPrevented || event.isComposing
      || event.ctrlKey || event.altKey || event.metaKey || !running || paused || titleShown) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    setWireframeView(!wireframeView);
  };
  window.addEventListener('keydown', wireframeKeydown);
  const applyPuddleReflections = (enabled: boolean) => {
    puddleReflections = enabled;
    if (useQualityStorage) savePuddleReflections(storage, enabled, reflectionsKey);
    runtime?.setPuddleReflections?.(enabled);
  };
  const applyQuality = (next: QualityTier) => {
    if (useQualityStorage) saveGraphicsQuality(storage, next, qualityKey);
    if (next === qualityTier) return;
    qualityTier = next;
    runtime?.setQuality?.(next);
  };
  // F147: Play list + saved-map start from the title screen.
  async function playEntries() {
    const { browserCityRepository } = await import('./editor/city-store.ts');
    const summaries = await browserCityRepository().list();
    // Saved maps only: the menu renders the original world itself, so a
    // storage failure here can never block starting it.
    return summaries.map(summary => ({
      id: summary.id, name: summary.name,
      detail: summary.extent + ' m \u00b7 ' + new Date(summary.updatedAt).toLocaleDateString(),
      disabled: summary.spawnStatus === 'missing' || summary.spawnStatus === 'invalid',
      ...(summary.spawnReason ? { reason: summary.spawnReason } : {}),
    }));
  }
  async function openCityPlay(id: string) {
    if (!ready || hidden || destroyed || !mapModes || mapModes.active() || restarting) return;
    restarting = true;
    titleShown = true;
    pauseMenu?.showTitleNotice();
    try {
      const [{ browserCityBackend, createCityRepository }, { progressStoreForPlay }] =
        await Promise.all([
          import('./editor/city-store.ts'), import('./editor/city-progress.ts'),
        ]);
      const backend = browserCityBackend();
      const loaded = await createCityRepository(backend).load(id);
      if (!loaded) { pauseMenu?.showTitleNotice('This saved map no longer exists.'); return; }
      await stopScene();
      if (hidden || destroyed) return;
      pauseMenu?.hideTitle();
      saveFeedback.hidden = true;
      await mapModes.play(loaded.doc, progressStoreForPlay({
        mode: 'menu', savesEnabled: saveEnabled, backend, storage, cityId: loaded.doc.id,
      }), {
        audio: audioSettings, quality: qualityTier, puddleReflections, wireframe: wireframeView,
        onSettings: setAudioSettings, onQuality: applyQuality,
        onPuddleReflections: applyPuddleReflections, onWireframe: setWireframeView,
      });
    } catch (error) {
      titleShown = true;
      showSaveFeedback();
      pauseMenu?.showTitle();
      pauseMenu?.showTitleNotice('This map could not be played: '
        + (error instanceof Error ? error.message : String(error)));
    } finally { restarting = false; }
  }
  const pauseMenu = menuEnabled ? createPauseMenu(host, {
    version: gameVersion, settings: audioSettings, quality: qualityTier, puddleReflections, wireframeView, resetEnabled: saveEnabled,
    onPuddleReflections: applyPuddleReflections,
    onWireframeView: setWireframeView,
    onQuality: applyQuality,
    blocked: () => !running || changingWorld || restarting || !!runtime?.blocked?.(),
    onPause(next) {
      paused = next;
      runtime?.resetInput();
      runtime?.setPaused?.(next);
    },
    onExit() {
      titleShown = true;
      void stopScene();
    },
    onStart() { pauseMenu?.showTitleNotice(); void startScene(); },
    playEntries,
    onPlayCity(id) { void openCityPlay(id); },
    onTestModes: openTestModes,
    testModesOpen: () => launchMenu?.isOpen() ?? false,
    onEditCity() { void openMapMode(); },
    onSettings: setAudioSettings,
    onReset() {
      if (restarting) return;
      if (localSave && !localSave.reset()) { showSaveFeedback('Could not delete the local save. Progress was not reset.'); return; }
      checkpoint = null;
      showSaveFeedback();
      restarting = true;
      titleShown = true;
      pauseMenu?.close();
      pauseMenu?.showTitle();
      void stopScene(false).finally(() => { restarting = false; });
    },
  }) : null;
  showSaveFeedback();
  const touchPause = touchLayout && pauseMenu ? createTouchPause(host, pauseMenu.open) : null;
  const touchFullscreen = touchLayout ? createTouchFullscreen(host) : null;
  type Location = { room: Interior; returnTo: PhysicsPose['position'] };
  let currentRoom: Location | null = null;
  let arrival: PhysicsPose['position'] | null = null;
  let deathNotice: string | null = null;
  let changingWorld = false;
  const fade = document.createElement('div');
  fade.className = 'world-fade';
  fade.setAttribute('aria-hidden', 'true');
  host.append(fade);
  let driveBenchmark: ReturnType<typeof createResolutionBenchmark> | undefined;
  async function restartDriveBenchmark() {
    await stopScene(false, true);
    if (driveBenchmark && !driveBenchmark.cancelled()) await startScene();
  }
  const lifecycle = createSessionLifecycle(async () => {
    const progress = playthrough, returnPoint = arrival;
    const { garage, paints } = progress;
    const dayNight = dayNightClock ? { ...dayNightClock, offset: dayNightClock.offset + progress.daylight } : undefined;
    let ambientPhase = dayNight ? sampleDayNight(dayNight.offset).phase : undefined;
    let routinePhase: LightPhase | undefined = routinesEnabled ? ambientPhase : undefined;
    const retailGap = (shop: RetailSite) => retailRoutineGap(routinePhase, shop.id);
    if (currentRoom) {
      const shop = retailEnabled ? ISLAND_RETAIL.find(shop => shop.id === currentRoom?.room.id) : undefined;
      let showerUsed = false, tvOn = true;
      const suiteActions = currentRoom.room.id === 'motel-suite' ? [
        { point: MOTEL_SUITE_POINTS.bed, label: 'Sleep', action: () => {
          const sleep = sleepAdvance((dayNightClock?.offset ?? 0) + progress.daylight);
          progress.daylight += sleep.seconds;
          progress.health?.heal(sleep.kind === 'night' ? 100 : 25);
          progress.place = { ...MOTEL.spawn, worldRevision: worldDefinition.revision };
          progress.markSave();
          savePlaythrough(progress);
          return sleep.kind === 'night'
            ? 'You sleep until morning. Health restored.'
            : 'You nap for a while. Sleep at dusk or night to skip to morning.';
        } },
        { point: MOTEL_SUITE_POINTS.shower, label: 'Shower', action: () => {
          if (showerUsed) return 'You are already fresh.';
          showerUsed = true;
          progress.health?.heal(25);
          return 'A hot shower. Health restored a little.';
        } },
        { point: MOTEL_SUITE_POINTS.tv, label: 'Watch TV', action: () => {
          tvOn = !tvOn;
          return tvOn ? 'Local weather: sunshine over the bay.' : 'TV off.';
        } },
      ] : undefined;
      const interior = await createInteriorSession({
      host, room: currentRoom.room, assets,
      ...(shop ? { retail: { site: shop, clock: progress.retail, gap: retailGap(shop) } } : {}),
      ...(suiteActions ? { interactables: suiteActions } : {}), health: progress.health, wallet: progress.wallet,
      forceWebGL: query.get('backend') === 'webgl2', quality: qualityTier,
      touch: touchLayout, paused: () => paused, suspended: () => changingWorld || paused, onExit: () => { void changeWorld(null); }, onError: failScene,
      ...(query.get('inspect') === '1' ? { inspect: data => view.showSceneDiagnostics(JSON.stringify(data)) } : {}),
      });
      interior.setWireframeView(wireframeView);
      return { ...interior, runtime: { resetInput: interior.resetInput, setQuality: interior.setQuality, setWireframeView: interior.setWireframeView } satisfies Runtime };
    }
    const resumePlace = !returnPoint ? progress.place : null;
    if (startupSplash?.visible()) startupSplash.show('Preparing graphics and physics…');
    const playerSpawn = returnPoint ?? (resumePlace ? { ...resumePlace, y: ISLAND_SPAWN.y }
      : progress.motelOwned && query.get('inspect') !== '1' && !overview && !benchmarkLike
        ? { ...MOTEL.spawn, y: ISLAND_SPAWN.y } : initialSpawn);
    let performanceTrace: PerformanceTrace | undefined;
    const groundVariant = groundComparison ? driveBenchmark?.groundVariant() ?? 'original'
      : inspection ? parseGroundVariant(query.get('ground')) : DEFAULT_GROUND_VARIANT;
    const legacyMaterialPreparation = query.get('material-preparation') === 'legacy';
    const previousMaterialPreparation = query.get('material-preparation') === 'variants';
    const scene = await createMainScene(host, {
      groundVariant, legacyMaterialPreparation, previousMaterialPreparation,
      trace: () => performanceTrace,
      ...(vehicleCamera ? { walkingCamera: vehicleCamera }
        : oceanComparisonMode ? { walkingCamera: { ...DEFAULT_WALKING_CAMERA, distance: 45, pitchDegrees: 48 } }
        : npcStressMode ? { walkingCamera: { ...DEFAULT_WALKING_CAMERA, distance: npcCameraDistance } }
        : signalInspection || eastInspection ? {walkingCamera:{...DEFAULT_WALKING_CAMERA,distance:eastInspection?100:65}} : {}),
      trafficSignals: signalsEnabled, residents: npcStressMode || residentsEnabled || policeEnabled || retailEnabled || fixedAmbientEnabled || breakdownEnabled || neighborhoodEnabled || cafeShelterEnabled || hospitalEnabled || economyEnabled, police:policeEnabled, wildlife: wildlifeEnabled, combat:combatEnabled, ...(dayNight ? { dayNight } : {}),
      deliveries: economyEnabled, goldenPalms: economyEnabled && !overview,
      outdoorWeather: weatherEnabled, beachCatalog: fixedAmbientEnabled,
      benchmarkUpscaling: upscalingDrive,
      originalOcean: oceanComparisonMode,
      fastRainReflections: weatherEnabled && (!fixedDiagnostic || requestedReflections === 'fast'),
      forceWebGL: query.get('backend') === 'webgl2',
      originalMaterials: query.get('inspect') === '1' && query.get('materials') === 'original',
      authoredCoasts: query.get('inspect') !== '1' || query.get('coast') !== 'original',
      // Allowed without inspection so the benchmark can compare both states of one build.
      originalMaterialPreparation: benchmarkLike || (inspection && query.get('material-preparation') === 'original'),
      originalStaticBatches: query.get('scenery-batches') === 'original',
      originalActorVisibility: query.get('actor-visibility') === 'original',
      ...(npcStressMode ? { fixedNpcDetail:npcStressDetail } : {}),
      originalShadows: query.get('shadows') === 'original',
      occlusionBubble: query.get('bubble') !== '0',
      neutralLighting: query.get('inspect') === '1' && query.get('lighting') === 'neutral',
      onError: failScene, ...(overview ? { overview, overviewBounds, obliqueOverview: (prisonOverview || skylineOverview || civicOverview || courthouseOverview || palmRidgeOverview || reservoirOverview || parkingOverview || waterfrontOverview) && query.get('angle') === 'oblique' } : { vegetationAssets: assets, staticScenery: scenery !== null }),
      ...(flightEnabled || vehicleStressMode ? { airfieldMarkings: [...HELIPAD_MARKINGS, ...RUNWAY_MARKINGS, ...AIRPORT_MARKINGS] } : {}),
      player: { position: playerSpawn, halfExtents: PLAYER_HALF_EXTENTS },
      // Ground tracks follow the actor's layer (deck vs underpass,
      // asphalt under a grass median), capability-gated like city play.
      trackSurface: (point, preferredY) => {
        if (!requireCapability(worldSource, 'tracks'))
          return { kind: 'water', y: preferredY ?? 0 };
        const hit = worldSource.surfaceAt(point, preferredY);
        return { kind: hit.kind, y: hit.y };
      },
      ...((garage || fuelEnabled) ? { landmarkBoxes: [...(garage ? WORKSHOP_BOXES : []), ...(fuelEnabled ? FUEL_BAY_MARKS : [])] } : {}),
      ...(garage ? {landmarkCatalogBoxes:[{id:'procedural-workshop',boxes:WORKSHOP_BOXES.filter(box=>box.part!=='paint')}]} : {}),
    });
    scene.setPuddleReflections(puddleReflections);
    scene.setWireframeView(wireframeView);
    scene.setRainStyle(query.get('rain-style') !== 'original');
    if (oceanComparisonMode) scene.setCameraTarget(oceanCamera(0), Math.PI);
    if (!overview && (!benchmarkLike || fixedDiagnostic)) {
      performanceTrace = createPerformanceTrace(scene.backend, scene.gpuTimingAvailable, undefined, scene.gpuTimingDiagnostics);
      performanceTrace.captureContext({ build: gameVersion, userAgent: navigator.userAgent,
        device: { platform: navigator.platform ?? null,
          hardwareConcurrency: navigator.hardwareConcurrency ?? null,
          deviceMemoryGb: (navigator as { deviceMemory?: number }).deviceMemory ?? null,
          maxTouchPoints: navigator.maxTouchPoints ?? null,
          screenWidth: window.screen?.width ?? null, screenHeight: window.screen?.height ?? null,
          devicePixelRatio: window.devicePixelRatio ?? null },
        flags: { backend: scene.backend, quality: qualityTier, wireframe: wireframeView,
          bubble: query.get('bubble') !== '0', puddleReflections,
          reflections: query.get('reflections'), profile: query.get('profile'),
          trace: query.get('trace') === '1', inspect: inspection, groundVariant,
          materialPreparation: benchmarkLike || (inspection && query.get('material-preparation') === 'original')
            ? 'original' : legacyMaterialPreparation ? 'legacy' : previousMaterialPreparation ? 'variants' : 'automatic' } });
      // Opt-in from startup to include the first terrain and model requests.
      if (query.get('trace') === '1') performanceTrace.start();
    }
    // Keep explicit inspection and benchmark reference framing reproducible.
    const calibratedCamera = menuEnabled && (!inspection || query.get('camera') === 'calibrated');
    const cameraLens = createCameraLens(touchLayout, calibratedCamera);
    scene.setCameraZoom(cameraLens.getZoom());
    if (vehicleCamera) scene.setCameraTarget(playerSpawn, vehicleCamera.yaw);
    const world = createWorldContext(worldDefinition);
    const parked = new Map<string, ReturnType<typeof createVehicleInstance>>();
    type DriveSite = Readonly<{ id: string; definition: ParkingSite['definition'] | typeof AMBULANCE | typeof CRUISER;
      pose: ParkingSite['pose']; scale: number }>;
    const residentParking = new Map<string, DriveSite>();
    const parkedHullShapes = new Map<string, StaticTriangleMesh>();
    const parkedHulls = new Map<string, ReturnType<typeof physics.createStaticTriangleMesh>>();
    // F149: the shared vehicle controller (same object the parked
    // instance owns) drives every original vehicle; main.ts is only
    // the adapter (sites, sampler, audio, jobs, respawn suppression).
    type Driven = { site: DriveSite; body: ReturnType<typeof physics.createDrivingBody>;
      controller: VehicleControllerState; halfHeight: number; halfExtents: PhysicsPose['position'];
      // F093: per-wheel model inside the controller, reset on entry.
      wheelsActive: boolean };
    const driven = new Map<string, Driven>();
    const adopted = new Map<string, { readonly art: { dispose(): void }; readonly unlockStep: number }>();
    type Boat = { site: BoatSite; body: ReturnType<typeof physics.createDrivingBody>; vehicle: ReturnType<typeof createVehicleInstance>;
      controller: VehicleControllerState; art: { dispose(): void } };
    const boats = new Map<string, Boat>();
    let boat: Boat | null = null;
    let ambulanceArt: { dispose(): void } | null = null;
    // Exploded wrecks burn briefly, then despawn (tile reload respawns
    // fresh). The controller emits 'wreck-expired' 6 s after the
    // explosion; pending entries wait while the player sits in it.
    const wreckExpiredPending = new Set<string>();
    // Exploded ambulance/cruiser stay gone until the player leaves the
    // area, instead of instantly respawning fresh at home.
    const wreckRespawnSuppressed = new Set<string>();
    let cruiserArt: { dispose(): void } | null = null;
    let aboard = false;
    let mounted: { site: DriveSite; vehicle: ReturnType<typeof createVehicleInstance>; pose: PhysicsPose } | null = null;
    // Bench sitting shares the vehicle-seat lifecycle: the walking
    // capsule is disposed while seated and recreated at a validated
    // stand spot, so no invisible body blocks the bench front.
    const benchSitting = createBenchSitting(scenery ? createBenchSeats(scenery.placements) : []);
    let benchExitBlocked = false;
    let physics: ReturnType<typeof createPhysicsSimulation>;
    try { physics = createPhysicsSimulation(PHYSICS_STEP_SECONDS); }
    catch (error: unknown) { world.dispose(); await scene.dispose(); throw error; }
    const flight = createFlightSession(physics, scene, airframes);
    let player: ReturnType<typeof createWalkingController>;
    const playerKnockdown = createPlayerKnockdown();
    const makePlayer = (position: PhysicsPose['position'], initialSwimming = false) => {
      playerKnockdown.reset();
      return createWalkingController(physics, scene.getGroundDirections(), PHYSICS_STEP_SECONDS, position, {
        curbHeightAt,
        // Swim only inside an authored volume near its surface and
        // not while standing on dry support: under a bridge/pier is
        // water, on the deck (or marina concrete) is walking.
        isWater: p => requireCapability(worldSource, 'swimming')
          && isSwimmableAt(worldSource, p, p.y, p.y - PLAYER_HALF_EXTENTS.y),
        isShore: isSwimmingShore,
        // F123 pit lake / F128 reservoir: swim and exit at the
        // local water level, not sea level.
        swimCenterYAt,
        shoreSupportAt: p => {
          const volume = worldSource.waterAt(p);
          if (volume && volume.level === 0) return undefined;
          const dry = worldSource.layersAt(p)
            .filter(layer => !layer.water && layer.role !== 'bed');
          if (!dry.length) return undefined;
          // Local-water shore (pit floor, reservoir slope); a dry
          // point next to local water reports its own support.
          const support = pickLayer(dry, volume?.level ?? dry[0]!.y).y;
          return support === 0 && !volume ? undefined : support;
        },
        isReady: p => worldSource.readinessAt(p, .5).ready, initialSwimming,
      });
    };
    try {
      if (garage) for (const box of WORKSHOP_BOXES) {
        if (box.solid) physics.createCuboid({ kind: 'fixed', position: box.position, halfExtents: box.halfExtents });
      }
      for (const limit of WATER_LIMITS) physics.createCuboid({ kind: 'fixed', ...limit });
      player = makePlayer(playerSpawn);
    } catch (error: unknown) { physics.dispose(); world.dispose(); await scene.dispose(); throw error; }

    const residentHalf = { x:RESIDENT_RADIUS,y:RESIDENT_HALF_HEIGHT,z:RESIDENT_RADIUS };
    const retailCast = retailEnabled ? createRetailCast(scene) : null;
    let activeShops: readonly RetailSite[] = [];
    const fixedAmbient = fixedAmbientEnabled ? createFixedAmbientScenes(scene,
      site => streaming.isReady(ambientSceneTiles.get(site.id) ?? [])) : null;
    let streetPreviewPlayed = false;
    const residents = residentsEnabled ? createResidents(scene.addResident,{
      ...(reactionInspection ? { fixture: reactionInspection } : {}),
      body(point) {
        const stand = physics.findCharacterStand(point,residentHalf);
        if (!stand) return null;
        const body = physics.createResidentBody(stand,RESIDENT_RADIUS,RESIDENT_HALF_HEIGHT);
        let floor = stand.y-RESIDENT_HALF_HEIGHT;
        return {
          token:body,
          move(pose) {
            const prone = pose.reaction !== undefined && (pose.reaction.stage === 'get-up' || pose.reaction.progress >= .5);
            // Body floor follows the visual curb lift (footY .032 at
            // grade, .172 on a raised sidewalk).
            const lift = Math.max(0, (pose.footY ?? .032) - .032);
            physics.moveResidentBody(body,{x:pose.x,y:floor+lift+(prone?RESIDENT_RADIUS+.08:RESIDENT_HALF_HEIGHT),z:pose.z},prone);
          },
          clear(p) {
            const next=physics.findCharacterStand(p,residentHalf,body,false);
            if(next)floor=next.y-RESIDENT_HALF_HEIGHT;
            return next !== null;
          },
          touchesPlayer:()=>physics.residentTouchesPlayer(body),
          dispose:()=>physics.removeBody(body),
        };
      },
    }) : null;
    const wildlife = wildlifeEnabled ? createWildlife(scene.addWildlife, scene.prepareWildlife) : null;
    const traffic = trafficEnabled ? createLocalTraffic(physics,scene,junctionInspection !== null,
      taxiInspection ? 'inspection' : query.get('inspect') === '1' ? 'off' : 'normal',takeoverInspection,signalsEnabled,signalInspection,busInspection,trafficReactionInspection) : null;
    const police=policeEnabled?createPolice(physics,scene):null;
    let coastGuardInside = false;
    let cruiserYardInside = false;
    const propSites=includeScenery ? [...createPropSites(worldDefinition.seed,props.get), ...createStreetLightSites(props.get)] : [];
    const interactiveProps: (typeof propSites[number] & { body:ReturnType<typeof physics.createImpactProp>; visual:ReturnType<typeof scene.addProp> })[]=[];
    type ResidentProp = typeof interactiveProps[number];
    const deferredPropSites = new Set<string>();
    function releaseProp(prop: ResidentProp): void {
      scene.removeStreetLight(prop.id);
      try { physics.removeBody(prop.body); } finally { prop.visual.dispose(); }
    }
    const fixedPropFootprint = ({ definition }: (typeof propSites)[number]) => {
      const { halfExtents: [x,,z], center: [cx,,cz] } = definition.collider;
      return Math.hypot(x + Math.abs(cx), z + Math.abs(cz)) + .35;
    };
    function updateProps(view: Bounds): void {
      if (!propSites.length) return;
      const player = getPlayerPose().position;
      for (let i = interactiveProps.length - 1; i >= 0; i--) {
        const prop = interactiveProps[i]!;
        if (!canEvictProp(player, prop.position, physics.getPose(prop.body).position,
          physics.getPose(prop.body, timing.alpha).position, view)) continue;
        interactiveProps.splice(i, 1);
        releaseProp(prop);
      }
      let reserved: Set<string> | undefined;
      // Try nearer props first when a wide view introduces many new sites.
      const distance = (site: (typeof propSites)[number]) => Math.hypot(site.position.x - player.x, site.position.z - player.z);
      const candidates = propSites.filter(site => !interactiveProps.some(prop => prop.id === site.id) && wantsProp(player, site.position, view));
      candidates.sort((a,b) => distance(a) - distance(b));
      for (const site of candidates) {
        if (deferredPropSites.has(site.id) && isPropInView(site.position, view)) continue;
        // A left-behind chassis or a neighboring displaced prop can still occupy
        // an otherwise clear authored home. Defer rather than intersect it.
        if (propHomeOccupied(site.position, [
          { ...player, radius: 0.5 },
          ...[...driven.values()].map(car =>
            ({ ...drivenPose(car).position, radius: 6 })),
          ...interactiveProps.map(prop => {
            const pose = physics.getPose(prop.body);
            const [x,y,z] = prop.definition.collider.halfExtents;
            return { ...pose.position,
              radius: physics.isPropActive(prop.body)
                ? 2 * Math.hypot(x,y,z) : Math.hypot(x,z) };
          }),
        ])) {
          deferredPropSites.add(site.id);
          continue;
        }
        reserved ??= new Set(criticalTiles().map(tile => tile.id));
        const needed = tilesIn(around(site.position, fixedPropFootprint(site))).filter(tile => !reserved!.has(tile.id));
        if (reserved.size + needed.length > tileBudget) continue;
        for (const tile of needed) reserved.add(tile.id);
        deferredPropSites.delete(site.id);
        const body = physics.createImpactProp(site.definition, site.position, site.yaw);
        try { interactiveProps.push({ ...site, body, visual: scene.addProp(site.definition) }); }
        catch (error) { physics.removeBody(body); throw error; }
      }
    }
    const drivingParkingPads = parking?.sites ?? [];
    const drivingSurface = (p: PhysicsPose['position']) => surfaceWithParking(p, drivingParkingPads,
      point => worldSource.surfaceAt(point, p.y).kind as ReturnType<typeof surfaceAt>);
    const yawOf = (pose: PhysicsPose): number => 2 * Math.atan2(pose.rotation.y, pose.rotation.w);
    const vehicleMass = (site: DriveSite) =>
      vehicleDefinitionFor(site.definition.id)!.massKg;
    // Site geometry exactly as the pre-controller wheel model used it:
    // wheelbase = scaled length * .58, track = scaled width * .82.
    const siteController = (site: DriveSite, integrity?: number) =>
      createVehicleController(site.definition.id, {
        x: site.pose.position[0], y: site.pose.position[1],
        z: site.pose.position[2], yaw: site.pose.yaw,
      }, { ...(integrity === undefined ? {} : { integrity }),
        wheelbase: site.definition.size[2] * site.scale * .58,
        track: site.definition.size[0] * site.scale * .82 });
    const parkedInstance = (site: DriveSite, integrity?: number) =>
      createVehicleInstance(site.id, site.definition, site.pose, integrity,
        { controller: siteController(site, integrity) });
    function drivenPose(car: Driven, alpha?: number): PhysicsPose {
      const pose = physics.getPose(car.body, alpha);
      return { position: { ...pose.position, y: pose.position.y - car.halfHeight }, rotation: pose.rotation };
    }
    function mountedPose(car: Driven, alpha?: number): PhysicsPose {
      const pose = drivenPose(car, alpha);
      return { position: { ...pose.position, y: pose.position.y + PLAYER_HALF_EXTENTS.y }, rotation: pose.rotation };
    }
    const taxiPose = (alpha?: number) => traffic?.taxiPose(alpha) ?? null;
    const seated = () => Boolean(mounted || aboard || flight.active() || taxiPose() || benchSitting.active());
    const seatMode = (): TransferVehicle | null => flight.active() ? 'air'
      : aboard ? 'boat' : mounted || taxiPose() ? 'road' : null;
    const transfer = createVehicleTransfer();
    const getPlayerPose = (alpha?: number) => {
      const benchPose = benchSitting.pose(alpha ?? 1);
      if (benchPose) return { position: benchPose.position,
        rotation: { x: 0, y: Math.sin(benchPose.yaw / 2), z: 0, w: Math.cos(benchPose.yaw / 2) } };
      const airborne = flight.pose(alpha);
      if (airborne) return airborne;
      const passenger = taxiPose(alpha);
      if (passenger) return passenger;
      if (aboard && boat) {
        const pose = physics.getPose(boat.body, alpha);
        return { ...pose, position: { ...pose.position, y: boat.site.seatY } };
      }
      if (!mounted) return player.getPose(alpha);
      const car = driven.get(mounted.site.id);
      return car ? mountedPose(car, alpha) : mounted.pose;
    };
    const boatPose = (craft: Boat, alpha?: number) => {
      const pose = physics.getPose(craft.body, alpha);
      return { ...pose, position: { ...pose.position, y: pose.position.y - craft.site.half.y } };
    };
    function docked(craft: Boat): boolean {
      const pose = boatPose(craft);
      return canDockBoat(pose.position, yawOf(pose), physics.getDrivingVelocity(craft.body), craft.site.berth);
    }
    function releaseBoat(craft: Boat): void {
      if (craft === boat && aboard) throw new Error('An occupied boat cannot unload.');
      boats.delete(craft.site.id);
      craft.vehicle.dispose();
      physics.removeBody(craft.body);
      craft.art.dispose();
    }
    function updateBoats(): void {
      if (!includeScenery) return;
      const viewer = getPlayerPose().position;
      for (const site of marinaEnabled ? [PUBLIC_BOAT, CHARTER_BOAT, JET_SKI_SITE, PATROL_BOAT, RESERVOIR_BOAT] : [PUBLIC_BOAT, PATROL_BOAT, RESERVOIR_BOAT]) {
        const { berth, placement, id } = site;
        const distance = Math.hypot(viewer.x - berth.x, viewer.z - berth.z);
        const craft = boats.get(id);
        if (craft) {
          if (craft !== boat && distance > 80) {
            const live = boatPose(craft).position;
            if (Math.hypot(viewer.x - live.x, viewer.z - live.z) > 80
              && !isPropInView(live, scene.getGroundViewBounds())) releaseBoat(craft);
          }
          continue;
        }
        if (distance > 60 || id !== BOAT_ID && !streaming.isReady(tilesIn(around(berth, 4)))) continue;
        const body = physics.createDrivingBody({ position: { ...berth, y: berth.y + site.half.y },
          halfExtents: site.half, yaw: placement.yaw, mass: site.massKg });
        let art: Boat['art'] | undefined;
        try {
          physics.setDrivingActive(body, false);
          art = scene.addVehicle(placement, site.definition.size);
          if (site.color) scene.paintVehicle(id, site.color);
          const vehicle = createVehicleInstance(id, site.definition,
            { position:placement.position, yaw:placement.yaw });
          boats.set(id, { site, body, art, vehicle,
            controller: vehicle.controller()! });
        } catch (error) {
          art?.dispose();
          physics.removeBody(body);
          throw error;
        }
      }
    }
    // F118: the hospital ambulance is a dynamic mission vehicle, spawned
    // near its bay like the boats and released (reset home, repaired)
    // only once far away and unseen, so abandoning it never softlocks.
    function updateAmbulance(): void {
      if (!includeScenery || !hospitalEnabled || player.getSnapshot().disposed) return;
      const viewer = getPlayerPose().position;
      const car = driven.get(AMBULANCE_ID);
      if (car) {
        if (mounted?.site.id === AMBULANCE_ID) return;
        const live = drivenPose(car).position;
        if (Math.hypot(viewer.x - live.x, viewer.z - live.z) > 90 &&
            !isPropInView(live, scene.getGroundViewBounds())) {
          ambulanceArt?.dispose(); ambulanceArt = null;
          physics.removeBody(car.body); driven.delete(AMBULANCE_ID);
          parked.get(AMBULANCE_ID)?.dispose(); parked.delete(AMBULANCE_ID);
          residentParking.delete(AMBULANCE_ID);
        }
        return;
      }
      const home = AMBULANCE_HOME.pose.position;
      if (wreckRespawnSuppressed.has(AMBULANCE_ID)) {
        if (Math.hypot(viewer.x - home[0], viewer.z - home[2]) <= 90) return;
        wreckRespawnSuppressed.delete(AMBULANCE_ID);
      }
      if (Math.hypot(viewer.x - home[0], viewer.z - home[2]) > 75 ||
          !streaming.isReady(tilesIn(around({ x: home[0], z: home[2] }, 4)))) return;
      const site: DriveSite = { id: AMBULANCE_ID, definition: AMBULANCE,
        pose: AMBULANCE_HOME.pose, scale: AMBULANCE_HOME.scale };
      const size = AMBULANCE.size.map(n => n * site.scale) as [number, number, number];
      const art = scene.addVehicle({ id: site.id, model: AMBULANCE.model,
        position: site.pose.position, yaw: site.pose.yaw,
        scale: [site.scale, site.scale, site.scale],
        bounds: around({ x: home[0], z: home[2] }, 4) }, size);
      try {
        const owner = parkedInstance(site);
        residentParking.set(site.id, site);
        parked.set(site.id, owner);
        const spawned = startDriving(site, owner.controller()!);
        physics.setDrivingActive(spawned.body, false);
        ambulanceArt = art;
      } catch (error) {
        art.dispose();
        residentParking.delete(site.id);
        parked.get(site.id)?.dispose(); parked.delete(site.id);
        const spawned = driven.get(site.id);
        if (spawned) { physics.removeBody(spawned.body); driven.delete(site.id); }
        throw error;
      }
    }
    // F126: the yard cruiser is driveable loot, spawned in its bay
    // like the ambulance and reset home only once far away and
    // unseen, so abandoning it never softlocks the yard.
    function updateCruiser(): void {
      if (!includeScenery || player.getSnapshot().disposed) return;
      const viewer = getPlayerPose().position;
      const car = driven.get(CRUISER_ID);
      if (car) {
        if (mounted?.site.id === CRUISER_ID) return;
        const live = drivenPose(car).position;
        if (Math.hypot(viewer.x - live.x, viewer.z - live.z) > 90 &&
            !isPropInView(live, scene.getGroundViewBounds())) {
          cruiserArt?.dispose(); cruiserArt = null;
          physics.removeBody(car.body); driven.delete(CRUISER_ID);
          parked.get(CRUISER_ID)?.dispose(); parked.delete(CRUISER_ID);
          residentParking.delete(CRUISER_ID);
        }
        return;
      }
      const home = COURTHOUSE.cruiserHome;
      if (wreckRespawnSuppressed.has(CRUISER_ID)) {
        if (Math.hypot(viewer.x - home.x, viewer.z - home.z) <= 90) return;
        wreckRespawnSuppressed.delete(CRUISER_ID);
      }
      if (Math.hypot(viewer.x - home.x, viewer.z - home.z) > 75 ||
          !streaming.isReady(tilesIn(around(home, 4)))) return;
      const site: DriveSite = { id: CRUISER_ID, definition: CRUISER,
        pose: { position: [home.x, .027, home.z], yaw: home.yaw }, scale: .9 };
      const size = CRUISER.size.map(n => n * site.scale) as [number, number, number];
      const art = scene.addVehicle({ id: site.id, model: CRUISER.model,
        position: site.pose.position, yaw: site.pose.yaw,
        scale: [site.scale, site.scale, site.scale],
        bounds: around(home, 4) }, size);
      try {
        const owner = parkedInstance(site);
        residentParking.set(site.id, site);
        parked.set(site.id, owner);
        const spawned = startDriving(site, owner.controller()!);
        physics.setDrivingActive(spawned.body, false);
        cruiserArt = art;
      } catch (error) {
        art.dispose();
        residentParking.delete(site.id);
        parked.get(site.id)?.dispose(); parked.delete(site.id);
        const spawned = driven.get(site.id);
        if (spawned) { physics.removeBody(spawned.body); driven.delete(site.id); }
        throw error;
      }
    }
    function startDriving(site: DriveSite,
        controller = parked.get(site.id)?.controller() ?? siteController(site)): Driven {
      const existing = driven.get(site.id);
      if (existing) {
        physics.setDrivingActive(existing.body, true);
        resetVehicleControllerMotion(existing.controller,
          { vx: 0, vz: 0, yawRate: 0 }, yawOf(drivenPose(existing)));
        return existing;
      }
      const [x, y, z] = site.pose.position;
      const [width, height, length] = site.definition.size;
      const halfHeight = height * site.scale / 2;
      const halfExtents = { x: width * site.scale / 2, y: halfHeight, z: length * site.scale / 2 };
      removeParkedHull(site.id);
      try {
        const body = physics.createDrivingBody({ position: { x, y: y + halfHeight, z }, yaw: site.pose.yaw,
          halfExtents, mass: vehicleMass(site) });
        const car: Driven = { site, body, halfHeight, halfExtents,
          controller, wheelsActive: false };
        driven.set(site.id, car);
        return car;
      } catch (error) {
        restoreParkedHull(site.id);
        throw error;
      }
    }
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
    const despawnWreck = (id: string): void => {
      if (id === AMBULANCE_ID) { ambulanceArt?.dispose(); ambulanceArt = null; }
      if (id === CRUISER_ID) { cruiserArt?.dispose(); cruiserArt = null; }
      const owned = adopted.get(id);
      if (owned) { adopted.delete(id); owned.art.dispose(); }
      else scene.hideVehicle(id);
      const car = driven.get(id);
      if (car) { physics.removeBody(car.body); driven.delete(id); }
      removeParkedHull(id);
      parkedHullShapes.delete(id);
      residentParking.delete(id);
      parked.get(id)?.dispose();
      parked.delete(id);
      paints.delete(id);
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
    const combined = (...sets: ReturnType<typeof tilesIn>[]) => {
      const tiles = new Map<string, ReturnType<typeof world.getTile>>();
      for (const set of sets) for (const tile of set) tiles.set(tile.id, tile);
      return [...tiles.values()];
    };
    const ambientSceneTiles = new Map(fixedAmbientEnabled ? FIXED_AMBIENT_SITES.map(
      site => [site.id, tilesIn(site.bounds)] as const) : []);
    const localFixtures = [...(retailEnabled ? ROADSIDE_FIXTURES : []), ...(cafeShelterEnabled ? [CAFE_PATIO] : [])];
    const overnightSites = routinesEnabled ? plannedNightParking ??= createParkingPlan(worldDefinition.seed, true,
      (bounds, {x,z}) => {
        const clearance = { min: { x: bounds.min.x - .7, z: bounds.min.z - .7 },
          max: { x: bounds.max.x + .7, z: bounds.max.z + .7 } };
        return !localFixtures.some(f => overlapsRetail(clearance,f.bounds))
          && (!dealerEnabled || (!overlapsRetail(clearance,DEALERSHIP.bounds) && !overlapsRetail(clearance,DEALER_WALKWAY)))
          && (!fixedAmbientEnabled || !FIXED_AMBIENT_SITES.some(site=>overlapsRetail(clearance,site.bounds)))
          && !propSites.some(p => p.position.x >= clearance.min.x && p.position.x <= clearance.max.x &&
            p.position.z >= clearance.min.z && p.position.z <= clearance.max.z)
          && !BREAKDOWN_SITES.some(p => Math.hypot(p.position.x-x,p.position.z-z) < 9)
          && Math.hypot(WORKSHOP.x-x,WORKSHOP.z-z) > WORKSHOP.radius + 5;
      }).overnight : [];
    const overnight = new Map<string, { site: typeof overnightSites[number]; release(): void }>();
    let nextOvernightUpdate = 0;
    let warmingOvernight: typeof overnightSites[number] | undefined;
    function updateOvernight(target: Point, bounds: Bounds, time: number) {
      if (!overnightSites.length || time < nextOvernightUpdate) return;
      nextOvernightUpdate = time + .25;
      warmingOvernight = undefined;
      const limit = routinePhase ? routineFor(routinePhase).parked : 0;
      for (const [id, parkedCar] of overnight) {
        const { site } = parkedCar;
        const [x,,z] = site.pose.position;
        // Dawn stops admissions, not cars still visible or beside the player.
        if (parkedRoutineIsHidden(site.bounds,bounds) && Math.hypot(target.x-x,target.z-z) > (limit ? 57 : 10)) {
          parkedCar.release();
          overnight.delete(id);
        }
      }
      if (overnight.size >= limit) return;
      const blockers = trafficBlockers(false);
      for (const site of overnightSites) {
        const [x,y,z] = site.pose.position;
        const distance = Math.hypot(target.x-x,target.z-z);
        if (overnight.has(site.id) || distance < 10 || distance > 47 || !parkedRoutineIsHidden(site.bounds,bounds)
          || blockers.some(p=>Math.hypot(p.x-x,p.z-z)<4+Math.hypot(p.halfWidth,p.halfLength))
          || traffic?.protectedPoints().some(p=>Math.hypot(p.x-x,p.z-z)<6)) continue;
        if (!streaming.isReady([world.getTileAt({x,z})])) {
          warmingOvernight ??= site;
          continue;
        }
        const size = site.definition.size.map(n=>n*site.scale) as [number,number,number];
        const body = physics.createCuboid({kind:'fixed',position:{x,y:y+size[1]/2,z},
          yaw:site.pose.yaw,halfExtents:{x:size[0]/2,y:size[1]/2,z:size[2]/2}});
        try {
          const visual = scene.addVehicle({id:site.id, model:site.definition.model, position:site.pose.position,
            yaw:site.pose.yaw, scale:[site.scale,site.scale,site.scale], bounds:site.bounds},size);
          overnight.set(site.id, {site,release() { try { visual.dispose(); } finally { physics.removeBody(body); } } });
        } catch (error) { physics.removeBody(body); throw error; }
        if (overnight.size >= limit) break;
      }
    }
    const marinaTile = marinaEnabled ? world.getTileAt(CHARTER_PIER.counter) : null;
    let marinaPresent = false;
    let dealerLeaseCount = 0;
    let releaseDealer: (() => void) | undefined;
    function retainDealer(catalogArt: readonly CatalogBoxArt[]): () => void {
      if (!dealerLeaseCount) {
        const bodies: ReturnType<typeof physics.createCuboid>[] = [];
        const art: {dispose(): void}[] = [];
        const release = () => {
          try { for (const handle of art) handle.dispose(); }
          finally { for (const body of bodies) physics.removeBody(body); }
        };
        try {
          for (const item of [...DEALER_BOXES.filter(b=>b.solid), ...DEALER_DISPLAYS.map(item=>item.collision)])
            bodies.push(physics.createCuboid({kind:'fixed',position:item.position,halfExtents:item.halfExtents}));
          art.push(scene.addFixtureBoxes(DEALER_BOXES,catalogArt));
          for (const display of DEALER_DISPLAYS) {
            art.push(scene.addVehicle(display.placement,display.size));
            scene.paintVehicle(display.placement.id,display.color);
          }
          releaseDealer = release;
        } catch (error) { release(); throw error; }
      }
      dealerLeaseCount++;
      return () => {
        if (--dealerLeaseCount) return;
        try { releaseDealer?.(); }
        finally { releaseDealer = undefined; }
      };
    }
    // F086: one non-enterable parked plane on the apron, leased with the
    // airport tiles like the dealership display cars.
    let airportLeaseCount = 0;
    let releaseAirport: (() => void) | undefined;
    function retainAirport(): () => void {
      if (!airportLeaseCount) {
        const size = PLANE.size.map(n => n * PLANE_SCALE) as [number, number, number];
        const { x, z, yaw } = AIRPORT.parkedPlane;
        const body = physics.createCuboid({ kind: 'fixed',
          position: { x, y: AIRCRAFT_GROUND + size[1] / 2, z }, yaw,
          halfExtents: { x: size[0] / 2, y: size[1] / 2, z: size[2] / 2 } });
        try {
          const visual = scene.addVehicle({ id: 'airport:parked-plane', model: PLANE.model,
            position: [x, AIRCRAFT_GROUND, z], yaw,
            scale: [PLANE_SCALE, PLANE_SCALE, PLANE_SCALE],
            bounds: { min: { x: x - size[2] / 2, z: z - size[2] / 2 },
              max: { x: x + size[2] / 2, z: z + size[2] / 2 } } }, size);
          releaseAirport = () => { try { visual.dispose(); } finally { physics.removeBody(body); } };
        } catch (error) { physics.removeBody(body); throw error; }
      }
      airportLeaseCount++;
      return () => {
        if (--airportLeaseCount) return;
        try { releaseAirport?.(); }
        finally { releaseAirport = undefined; }
      };
    }
    let shorelineBarrierCount = 0, treeColliderCount = 0;
    // Bench/shelter solids follow their scenery placement: one set of
    // fixed cuboids per placement, reference-counted across the tiles
    // whose bounds overlap it, released with the last referencing tile.
    const scenerySolids = new Map<string, { bodies: ReturnType<typeof physics.createCuboid>[]; refs: number }>();
    const retainScenerySolids = (placements: ReturnType<NonNullable<typeof scenery>['inTile']>) => {
      const held = placements.filter(placement => placement.solids?.length);
      for (const placement of held) {
        const entry = scenerySolids.get(placement.id);
        if (entry) entry.refs++;
        else scenerySolids.set(placement.id, {
          bodies: scenerySolidBoxes(placement).map(box =>
            physics.createCuboid({ kind: 'fixed', ...box })),
          refs: 1,
        });
      }
      return () => {
        for (const placement of held) {
          const entry = scenerySolids.get(placement.id);
          if (!entry || --entry.refs > 0) continue;
          scenerySolids.delete(placement.id);
          for (const body of entry.bodies) physics.removeBody(body);
        }
      };
    };
    // F097/D-137: 40 m tiles keep the resident world area of the former
    // 64-tile 20 m budget, so residency caps at 16 with one load per update.
    const tileBudget = 16;
    const foundations = !inspection || query.get('foundations') !== 'original';
    const tileRequest = (tile: ReturnType<typeof world.getTile>) => {
      const carSites = parking?.inTile(tile.bounds) ?? [];
      const nightPads = overnightSites.filter(site => overlapsRetail(site.bounds,tile.bounds));
      const request: TileRequest = { kind: 'tile', bounds: tile.bounds, replace: scenery?.changes,
        parking: carSites, parkingPads: nightPads, foundations };
      // The app owns one immutable scenery plan. Exact per-scene parking
      // inputs and preview flags distinguish otherwise identical tile IDs.
      const key = JSON.stringify([tile.id, foundations, carSites.map(s => s.id), nightPads.map(s => s.id)]);
      return { key, request, carSites, nightPads };
    };
    const prepareTile = (tile: ReturnType<typeof world.getTile>, signal: AbortSignal) => {
      const { key, request, carSites, nightPads } = tileRequest(tile);
      const ready = async (data: ReturnType<typeof buildIslandMesh>) => {
        const plannedPlants = vegetationFor?.(tile.bounds);
        const plants = flightEnabled
          ? plannedPlants?.filter(p => !intersectsHelipad(p.clearance) && !intersectsRunway(p.clearance, 2)
            && !intersectsAirport(p.clearance, 1))
          : plannedPlants;
        const fixtures = localFixtures.filter(f => {
          const { min, max } = tile.bounds;
          return f.anchor.x >= min.x && f.anchor.x < max.x && f.anchor.z >= min.z && f.anchor.z < max.z;
        });
        const fixtureCatalog = await Promise.all(fixtures.map(fixture=>prepareCatalogBoxArt([{
          id:fixture.id==='sunset-snacks'?'procedural-roadside-food-stand':fixture.id==='boulevard-food-truck'?'procedural-food-truck-counter':'procedural-cafe-patio',
          boxes:fixture.id==='boulevard-food-truck'?fixture.boxes.slice(1,5):fixture.boxes.slice(1),
        }])));
        const dealerCatalog=dealerEnabled&&overlapsRetail(DEALERSHIP.bounds,tile.bounds)
          ?await prepareCatalogBoxArt([{id:'procedural-dealership-showroom',boxes:DEALER_SHOWROOM_BOXES}]):[];
        const charterCatalog=marinaTile?.id===tile.id
          ?await prepareCatalogBoxArt([{id:'procedural-charter-counter',boxes:CHARTER_BOXES.filter(box=>box.position.y>.18)}]):[];
        if(signal.aborted)throw new DOMException('Tile preparation cancelled','AbortError');
        const retailPlants = localFixtures.length || dealerEnabled ? plants?.filter(p =>
          !localFixtures.some(f => overlapsRetail(p.clearance, f.bounds)) &&
          (!dealerEnabled || (!overlapsRetail(p.clearance,DEALERSHIP.bounds) && !overlapsRetail(p.clearance,DEALER_WALKWAY)))) : plants;
        const trunks = retailPlants?.flatMap(getPlantTrunks) ?? [];
        return {
          activate() {
            const activationSpan = performanceTrace?.span();
            const activeSites = carSites.filter(site => !garage?.suppresses(site.id));
            const body = data.collider ? physics.createStaticTriangleMesh(data.collider, false, trunks) : null;
            let vehicleBarrier: ReturnType<typeof physics.createStaticTriangleMesh> | null = null;
            let visual: ReturnType<typeof scene.addIslandTile>;
            const retailBodies: ReturnType<typeof physics.createCuboid>[] = [];
            const retailArt: { dispose(): void }[] = [];
            const tileScenery = scenery?.inTile(tile.bounds) ?? [];
            const releaseScenerySolids = retainScenerySolids(tileScenery);
            const releaseRetail = () => {
              try { for (const handle of retailArt) handle.dispose(); }
              finally { for (const fixtureBody of retailBodies) physics.removeBody(fixtureBody); }
            };
            try {
              if (dealerEnabled && overlapsRetail(DEALERSHIP.bounds,tile.bounds))
                retailArt.push({dispose:retainDealer(dealerCatalog)});
              if (flightEnabled && overlapsRetail(AIRPORT.bounds,tile.bounds))
                retailArt.push({dispose:retainAirport()});
              if (marinaTile?.id === tile.id) {
                for (const item of CHARTER_BOXES)
                  if (item.solid) retailBodies.push(physics.createCuboid({kind:'fixed',position:item.position,halfExtents:item.halfExtents}));
                retailArt.push(scene.addFixtureBoxes(CHARTER_BOXES,charterCatalog));
              }
              for (const [fixtureIndex,fixture] of fixtures.entries()) {
                for (const box of [...fixture.boxes, ...(fixture.collision ? [fixture.collision] : [])])
                  if (box.solid) retailBodies.push(physics.createCuboid({ kind: 'fixed', position: box.position, halfExtents: box.halfExtents }));
                retailArt.push(scene.addFixtureBoxes(fixture.boxes,fixtureCatalog[fixtureIndex]!));
                if (fixture.decorations) retailArt.push(scene.addDecorations(fixture.decorations));
                if (fixture.truck) retailArt.push(scene.addVehicle(fixture.truck.placement, fixture.truck.size));
              }
              if (data.vehicleBarrier) { vehicleBarrier = physics.createStaticTriangleMesh(data.vehicleBarrier, true); shorelineBarrierCount++; }
              for (const { id, shape } of data.parkedColliders ?? []) {
                if (garage?.suppresses(id)) continue;
                parkedHullShapes.set(id, shape);
                restoreParkedHull(id);
              }
              visual = scene.addIslandTile(tile.id, data, retailPlants, [
                ...tileScenery,
                // Parked cars are drivable loot: movable art, or moveVehicle
                // silently drops every pose and the model stays at spawn.
                ...activeSites.map(site => ({ id: site.id, model: site.definition.model, position: site.pose.position,
                  yaw: site.pose.yaw, scale: [site.scale, site.scale, site.scale] as const, bounds: site.bounds,
                  movable: true as const })),
              ]);
              for (const site of carSites) {
                if (garage?.suppresses(site.id)) {
                  // The tile fallback exists even with no registered scenery entry.
                  visual.hideFallback(site.id);
                } else {
                  const paint = PAINTS.find(choice => choice.id === paints.get(site.id));
                  if (paint) scene.paintVehicle(site.id, paint.color);
                }
              }
            } catch (error: unknown) {
              releaseScenerySolids();
              releaseRetail();
              for (const { id } of carSites) { removeParkedHull(id); parkedHullShapes.delete(id); }
              if (vehicleBarrier) { physics.removeBody(vehicleBarrier); shorelineBarrierCount--; }
              if (body) physics.removeBody(body);
              throw error;
            }
            for (const site of activeSites) {
              residentParking.set(site.id, site);
              parked.set(site.id, parkedInstance(site));
            }
            if (marinaTile?.id === tile.id) marinaPresent = true;
            treeColliderCount += body ? trunks.length : 0;
            let removed = false;
            if (activationSpan) performanceTrace?.event('chunk-activate', tile.id, activationSpan);
            return { dispose() {
              if (removed) return;
              const unloadSpan = performanceTrace?.span();
              removed = true;
              if (marinaTile?.id === tile.id) marinaPresent = false;
              for (const { id } of nightPads) {
                overnight.get(id)?.release();
                overnight.delete(id);
              }
              for (const { id } of carSites) {
                if (parked.get(id)?.tryRelease() === false) throw new Error('An occupied car cannot unload.');
                parked.delete(id);
                residentParking.delete(id);
                const car = driven.get(id);
                if (car) { physics.removeBody(car.body); driven.delete(id); }
                removeParkedHull(id);
                parkedHullShapes.delete(id);
              }
              try {
                if (vehicleBarrier) { physics.removeBody(vehicleBarrier); shorelineBarrierCount--; }
                if (body) { physics.removeBody(body); treeColliderCount -= trunks.length; }
              } finally { try { releaseRetail(); } finally { releaseScenerySolids(); visual.dispose(); } }
              if (unloadSpan) performanceTrace?.event('chunk-unload', tile.id, unloadSpan);
            } };
          },
          dispose() { /* CPU data is owned by the bounded map cache or the result. */ },
        };
      };
      if (usePreparedTiles) {
        const cached = mapPreparation.cachedTile(key);
        if (cached) return ready(cached);
        const waiting = performanceTrace?.span();
        return mapPreparation.prepare(key, request, signal).then(result => {
          if (waiting) performanceTrace?.event('chunk-prepare', tile.id, waiting);
          return ready(result.data);
        });
      }
      return prepareCatalogTileArt(request.bounds).then(catalogArt => {
      if (signal.aborted) throw new DOMException('Tile preparation cancelled', 'AbortError');
      const meshSpan = performanceTrace?.span();
      let phaseSpan = meshSpan ? performanceTrace?.span() : undefined;
      const data = buildIslandMesh(request.bounds, 'tile', request.replace, carSites, true, nightPads, foundations,
        meshSpan ? (phase: TileMeshPhase) => {
          if (phaseSpan) performanceTrace?.event(`chunk-mesh-${phase}`, tile.id, phaseSpan);
          phaseSpan = performanceTrace?.span();
        } : undefined, catalogArt);
      if (meshSpan) performanceTrace?.event('chunk-mesh', tile.id, meshSpan);
      return ready(data);
      });
    };
    const streaming = createTileStreamer(world, { maxResident: tileBudget, maxConcurrentLoads: 1, workPerUpdate: 1,
      onError: failScene, load: prepareTile });
    const breakdown = breakdownEnabled ? createRoadsideBreakdown(
      breakdownInspection ? [BREAKDOWN_INSPECTION_SITE] : BREAKDOWN_SITES, {
        ready: site => streaming.isReady([world.getTileAt(site.position)]),
        mount(site) {
          const [width, height, length] = BREAKDOWN_SIZE;
          const center = { ...site.position, y: BREAKDOWN_BASE + height / 2 };
          const hull = { x: width / 2, y: height / 2, z: length / 2 };
          const driverPose = { ...site.driver, y: PLAYER_HALF_EXTENTS.y + .035 };
          if (!physics.isRoadSpawnClear(center, hull, site.yaw)
            || !physics.isCharacterClear(driverPose, PLAYER_HALF_EXTENTS)) return null;
          const cleanup: (() => void)[] = [];
          const dispose = () => {
            const errors: unknown[] = [];
            for (const close of cleanup.splice(0).reverse()) {
              try { close(); } catch (error) { errors.push(error); }
            }
            if (errors.length) throw new AggregateError(errors, 'Breakdown cleanup failed.');
          };
          try {
            const body = physics.createCuboid({ kind: 'fixed', position: center,
              halfExtents: { x: hull.z, y: hull.y, z: hull.x } });
            cleanup.push(() => physics.removeBody(body));
            const placement = breakdownPlacement(site);
            const car = scene.addVehicle(placement, BREAKDOWN_SIZE);
            cleanup.push(car.dispose);
            const driver = scene.addResident(placement.id + ':driver');
            cleanup.push(driver.dispose);
            const yaw = Math.atan2(site.position.x - site.driver.x, site.position.z - site.driver.z);
            const animate = (seconds: number) => driver.move({ ...site.driver, yaw, seconds, motion: 'idle' });
            animate(0);
            const lamps = scene.addHazardLamps(placement, BREAKDOWN_SIZE);
            cleanup.push(lamps.dispose);
            return { showHazards: lamps.showHazards, animate, dispose };
          } catch (error) {
            try { dispose(); } catch (cleanupError) {
              throw new AggregateError([error, cleanupError], 'Breakdown activation failed.');
            }
            throw error;
          }
        },
      }, breakdownInspection ? { firstDelay: 1.25 } : {}) : null;
    let cafeGuests: ReturnType<typeof mountCafeGuests> | undefined;
    let cafeShelter: ReturnType<typeof createCafeShelter> | undefined;
    let cafeState: ReturnType<ReturnType<typeof createCafeShelter>['step']> | undefined;
    function leaveCafePatio() {
      cafeShelter = undefined;
      cafeState = undefined;
      cafeGuests?.dispose();
      cafeGuests = undefined;
    }
    let orangeSpill: ReturnType<typeof createOrangeSpill> | undefined;
    let fishing: AnglerSample | undefined;
    const stories = orangeInspection ? [ORANGE_SITE] : anglerInspection ? [ANGLER_SITE] : [ORANGE_SITE, ANGLER_SITE];
    const neighborhood = neighborhoodEnabled ? createOffscreenEvent(stories, {
      ready: site => streaming.isReady([world.getTileAt(site.position)]),
      mount(site) {
        if (site.id === 'angler') {
          const angler = scene.addResident(site.id + ':fisher');
          const watcher = scene.addResident(site.id + ':watcher');
          const art = scene.addAnglerArt();
          let firstLook: number | undefined;
          const draw = (seconds: number) => {
            fishing = sampleAngler(seconds);
            angler.move(fishing.angler); watcher.move(fishing.watcher);
            art.update(fishing);
          };
          draw(0);
          return { animate(age: number) { firstLook ??= age; draw(age - firstLook); },
            dispose() {
              fishing = undefined;
              try { art.dispose(); } finally { try { angler.dispose(); } finally { watcher.dispose(); } }
            } };
        }
        const driver = scene.addResident(site.id + ':shopper');
        const art = scene.addOrangeArt();
        const oranges = createOrangeSpill();
        orangeSpill = oranges;
        let firstLook: number | undefined;
        function draw() {
          const sample = oranges.sample();
          driver.move(sample.pose);
          art.update(sample);
        }
        draw();
        return { animate(age: number) {
          firstLook ??= age;
          oranges.advance(age - firstLook);
          draw();
        }, dispose() {
          orangeSpill = undefined;
          try { art.dispose(); } finally { driver.dispose(); }
        } };
      },
    }, orangeInspection || anglerInspection ? { firstDelay: 1.25 } : { firstDelay: 6 + Math.random() * 18 }) : null;
    const around = (position: { x: number; z: number }, radius: number): Bounds => ({
      min: { x: position.x - radius, z: position.z - radius }, max: { x: position.x + radius, z: position.z + radius } });
    const trafficBlockers = (includeOvernight = true, includeMotion = false) => {
      const player = getPlayerPose().position;
      // Oriented footprints with centre height for traffic, same
      // obstacle contract as Custom Map play; no flattened yaw/y.
      return [...(taxiPose() || (flight.active() && player.y > 4) ? [] : [{ ...player, halfWidth: .45, halfLength: .5, halfHeight: .9, honk: true }]),
        ...[...driven.values()].map(car => { const pose = drivenPose(car);
          return { ...pose.position, y: pose.position.y + car.halfHeight,
            yaw: yawOf(pose), halfWidth: 1.2, halfLength: 2.6,
            halfHeight: car.halfHeight, honk: true,
            ...(includeMotion?physics.getDrivingVelocity(car.body):{}) }; }),
        ...(includeOvernight ? [...overnight.values()].map(({site}) => ({
          x: site.pose.position[0], z: site.pose.position[2],
          halfWidth: (site.bounds.max.x-site.bounds.min.x)/2, halfLength: (site.bounds.max.z-site.bounds.min.z)/2,
        })) : []),
        ...interactiveProps.map(prop => {
          const [x,y,z] = prop.definition.collider.halfExtents;
          const radius = physics.isPropActive(prop.body) ? Math.min(3,2*Math.hypot(x,y,z)) : Math.hypot(x,z);
          return { ...physics.getPose(prop.body).position, halfWidth: radius, halfLength: radius, halfHeight: y };
        })];
    };
    const residentHazards = () => [
      ...(police?.blockers().map(p=>({...p,radius:2.55}))??[]),
      ...trafficBlockers().map(p=>({...p,radius:Math.hypot(p.halfWidth,p.halfLength)})),
      ...(traffic?.protectedPoints().map(p=>({...p,radius:2.8}))??[]),
    ];
    // Tile/collision residency bound onto the contract; exact layer
    // queries above never wait for streaming.
    worldSource.bindReadiness((point, radius) => {
      const ready = streaming.isReady(tilesIn(around(point, radius)));
      return { tiles: ready, collision: ready, ready };
    });
    const wildlifeReady = (p: {x:number;z:number},radius:number)=>streaming.isReady(tilesIn(around(p,radius)));
    const residentGroundReady = (p: {x:number;z:number})=>streaming.isReady(tilesIn(around(p,.3)));
    const collisionFootprints = () => {
      const position = getPlayerPose().position;
      const car = mounted ? driven.get(mounted.site.id) : undefined;
      // The occupied/nearby player hull (and its parked identity owner) plus
      // live police collision are non-negotiable. Police's next route node
      // is prefetch: its controller already checks readiness before moving.
      const essential = tilesIn(around(position, Math.max(1.1, flight.criticalFootprint(), car || aboard || taxiPose() ? 5.5 : 0)));
      if (car && !adopted.has(car.site.id))
        essential.push(world.getTileAt({ x: car.site.pose.position[0], z: car.site.pose.position[2] }));
      const policeTiles = police?.protectedPoints().flatMap(({point,radius})=>tilesIn(around(point,radius))) ?? [];
      essential.push(...policeTiles);
      const actors: { point: { x:number; z:number }; tiles: ReturnType<typeof tilesIn>; release: () => void }[] = [];
      for (const actor of traffic?.collisionActors() ?? []) {
        const tiles = tilesIn(around(actor.point, traffic!.footprint));
        if (actor.release) actors.push({ ...actor, release: actor.release, tiles });
        else essential.push(...tiles);
      }
      for (const actor of residents?.collisionActors() ?? [])
        actors.push({ ...actor, tiles: tilesIn(around(actor.point, RESIDENT_RADIUS)) });
      for (const [id] of adopted) {
        const actor = driven.get(id)!;
        if (actor === car) continue; // already covered by the player's hull
        const point = drivenPose(actor).position;
        actors.push({ point, tiles: tilesIn(around(point, 3.6)), release: () => releaseAdopted(id) });
      }
      for (const prop of interactiveProps) {
        const point = physics.getPose(prop.body).position;
        // Fixed props don't travel. Reserve a swept margin for a knocked prop,
        // not a 9 m neighbourhood around every standing lamp and fence.
        const radius = physics.isPropActive(prop.body) ? 9 : fixedPropFootprint(prop);
        actors.push({point, tiles: tilesIn(around(point, radius)), release() {
          const index = interactiveProps.indexOf(prop);
          if (index >= 0) interactiveProps.splice(index, 1);
          deferredPropSites.add(prop.id);
          propWasActive.delete(prop.id);
          releaseProp(prop);
        }});
      }
      return { essential, actors };
    };
    const criticalTiles = () => {
      const { essential, actors } = collisionFootprints();
      return combined(essential, ...actors.map(actor => actor.tiles));
    };
    const settleCollisionBudget = (view: Bounds) => {
      const { essential, actors } = collisionFootprints();
      const raw = combined(essential, ...actors.map(actor => actor.tiles));
      if (raw.length <= tileBudget) return raw;
      // Pressure is handled by the actor owners before requesting terrain;
      // never simulate a live body on a footprint that was sliced away.
      const center = getPlayerPose().position;
      const distance = (p: { x: number; z: number }) => Math.hypot(p.x - center.x, p.z - center.z);
      actors.sort((a,b) => Number(isPropInView(b.point, view)) - Number(isPropInView(a.point, view))
        || distance(a.point) - distance(b.point));
      const { tiles, deferred } = fitCollisionFootprints(essential, actors, tileBudget);
      for (const actor of deferred) actor.release();
      return tiles;
    };
    const expandBounds = (bounds: Bounds, padding: number): Bounds => ({
      min: { x: bounds.min.x - padding, z: bounds.min.z - padding },
      max: { x: bounds.max.x + padding, z: bounds.max.z + padding } });
    const relevance = (viewBounds = scene.getGroundViewBounds(), protectedTiles = criticalTiles()) => {
      const expand = (padding: number) => expandBounds(viewBounds, padding);
      const center = getPlayerPose().position;
      const distance = (tile: ReturnType<typeof world.getTile>) =>
        Math.hypot(tile.bounds.min.x + tile.bounds.max.x - 2 * center.x, tile.bounds.min.z + tile.bounds.max.z - 2 * center.z);
      const routePoint = police?.nextRoutePoint();
      const ahead = routePoint ? combined(protectedTiles, tilesIn(around(routePoint, POLICE_FOOTPRINT))) : protectedTiles;
      const priority = ahead.length <= tileBudget ? ahead : protectedTiles;
      const visible = tilesIn(expand(2));
      if (flight.active()) visible.sort((a,b) => distance(a) - distance(b));
      const wanted = combined(priority, visible);
      if (flight.active()) wanted.splice(tileBudget);
      const parkedOrigins = [...driven.values()].flatMap(actor => {
        if (adopted.has(actor.site.id)) return [];
        const p = drivenPose(actor).position;
        return Math.hypot(p.x - center.x, p.z - center.z) < 52
          ? [world.getTileAt({ x: actor.site.pose.position[0], z: actor.site.pose.position[2] })] : [];
      });
      const retained = combined(wanted, parkedOrigins, tilesIn(expand(4)));
      // Off-screen casters shade the visible ground. Admit them nearest to the
      // player first; visible and protected work keeps the tile budget for itself.
      const casters = scene.getShadowCasterBounds(viewBounds);
      if (casters) {
        const extra = tilesIn(casters).filter(tile => !wanted.some(w => w.id === tile.id)).sort((a, b) => distance(a) - distance(b));
        for (const tile of extra) {
          if (wanted.length >= tileBudget) break;
          wanted.push(tile);
          retained.push(tile);
        }
      }
      const warming=[...(police?.warming().map(point=>({point,radius:POLICE_FOOTPRINT}))??[]),
        ...(traffic?.warming().map(point=>({point,radius:traffic.footprint}))??[])];
      for (const {point,radius} of warming) {
        const tiles = tilesIn(around(point,radius));
        // Reserve whole footprints only, after active actors and the visible view.
        const future = combined(retained,tiles);
        if (future.length > tileBudget) continue;
        retained.splice(0,retained.length,...future);
        wanted.splice(0,wanted.length,...combined(wanted,tiles));
      }
      const roadside = breakdown?.interest() ?? neighborhood?.interest();
      if (roadside) {
        const tile = world.getTileAt(roadside.position);
        if (!retained.some(t => t.id === tile.id) && retained.length < tileBudget) retained.push(tile);
        if (retained.some(t => t.id === tile.id) && wanted.length < tileBudget && !wanted.some(t => t.id === tile.id)) wanted.push(tile);
      }
      for (const site of [...(warmingOvernight ? [warmingOvernight] : []), ...[...overnight.values()].map(car=>car.site)]) {
        const [x,,z] = site.pose.position;
        const tile = world.getTileAt({x,z});
        if (!retained.some(t=>t.id===tile.id) && retained.length < tileBudget) retained.push(tile);
        if (retained.some(t=>t.id===tile.id) && wanted.length < tileBudget && !wanted.some(t=>t.id===tile.id)) wanted.push(tile);
      }
      return capTileRelevance({ protected: priority, wanted, retained }, tileBudget, center);
    };
    try {
      // Startup completes visible/essential terrain before enabling simulation or keyboard input.
      const prepareInitialTerrain = async () => {
        let initial = relevance();
        const report = () => {
          if (startupSplash?.visible())
            startupSplash.tiles(initial.wanted.filter(tile => streaming.isReady([tile])).length, initial.wanted.length);
        };
        report();
        while (!streaming.isReady(initial.wanted)) {
          streaming.update(initial);
          await streaming.waitForLoads();
          initial = relevance();
          report();
        }
      };
      await prepareInitialTerrain();
      if (returnPoint || resumePlace) {
        physics.step(); // Publish the just-prepared static collision data before the support query.
        const spawnGround = elevatedGroundAt(playerSpawn);
        const stand = spawnGround !== undefined
          ? physics.findCharacterStand(playerSpawn, PLAYER_HALF_EXTENTS,
            player.physicsBody(), false, spawnGround)
          : physics.findCharacterStand(playerSpawn, PLAYER_HALF_EXTENTS, player.physicsBody(), false);
        if (!stand && returnPoint) throw new Error('No safe exterior door landing.');
        player.dispose();
        player = makePlayer(stand ?? initialSpawn);
        if (!stand) {
          progress.place = null;
          progress.markSave();
          scene.setCameraTarget(initialSpawn, 0);
          await prepareInitialTerrain();
        }
      }
    } catch (error: unknown) {
      try { await streaming.dispose(); } finally {
        player.dispose(); physics.dispose(); world.dispose(); await scene.dispose();
      }
      throw error;
    }
    let combatInput: ReturnType<typeof createCombatInput>|null=null;
    let workshopView: ReturnType<typeof createWorkshopView> | null = null;
    let fuelView: ReturnType<typeof createFuelView> | null = null;
    let dealerView: ReturnType<typeof createDealerView> | null = null;
    let marinaView: ReturnType<typeof createMarinaCharterView> | null = null;
    let motelView: ReturnType<typeof createMotelView> | null = null;
    let hospitalView: ReturnType<typeof createHospitalView> | null = null;
    let marketView: ReturnType<typeof createMarketView> | null = null;
    let teleporting = false;
    let lastTeleport: { destination: { x: number; z: number }; arrived: boolean; stage: string } | null = null;
    const cloudTransition = overview ? null : createCloudTransitionView(host);
    // Shared pause gate (same controller as city play): named
    // suspension sources composed once for input handling.
    const pauseGate = createPauseGate();
    pauseGate.set('pause', () => paused);
    pauseGate.set('changing-world', () => changingWorld);
    pauseGate.set('teleport', () => teleporting);
    pauseGate.set('views', () => !!workshopView?.isOpen() || !!dealerView?.isOpen()
      || !!marinaView?.isOpen() || !!motelView?.isOpen() || !!hospitalView?.isOpen()
      || !!marketView?.isOpen() || !!fuelView?.isOpen());
    pauseGate.set('minimap', () => minimap?.isOpen() ?? false);
    pauseGate.set('combat-wheel', () => combatInput?.wheelOpen() ?? false);
    const suspended = () => pauseGate.paused;
    const input = createKeyboardInput(window, document, undefined, suspended, flight.active);
    const touch = touchLayout ? createTouchControls(host,suspended,combatEnabled ? () => combatInput?.openWheel() : undefined, true) : null;
    const resetInputs = () => { input.reset(); touch?.reset(); };
    const minimap = overview || !requireCapability(worldSource, 'minimap') ? null
      : createMinimap(host, worldSource.bounds, minimapImage ??= buildMinimapImage(
      worldSource.bounds, worldSource.mapLayers() as ReturnType<typeof getIslandMapLayers>, [
        ...DISTRICT_BUILDINGS.map(plot=>plot.bounds),
        PUBLIC_PARKING.deck,
        MOTEL.bounds,
        HOSPITAL.bounds,
        ...SKYLINE.buildings.map(b=>({min:{x:b.l,z:b.n},max:{x:b.r,z:b.s}})),
        ...DOWNTOWN_SHOPS.map(s=>({min:{x:s.x-s.width/2,z:s.backZ},max:{x:s.x+s.width/2,z:s.frontZ}})),
      ], landmarks), playerSpawn, resetInputs, landmarks, () => !paused && !teleporting && !workshopView?.isOpen() && !fuelView?.isOpen() && !dealerView?.isOpen() && !marinaView?.isOpen() && !motelView?.isOpen() && !hospitalView?.isOpen() && !marketView?.isOpen(), { select: selectTeleportDestination, hint: teleportHint });
    const wantedView=police?createWantedView(host):null;
    const { health, wallet, deliveries, vehicleJobs, stolen } = progress;
    const emergency = progress.emergency;
    function theftWitness(position:PhysicsPose['position']) {
      if(!police)return false;
      const playerBody=player.physicsBody();
      return residents?.witnesses().some(({point,body})=>Math.hypot(point.x-position.x,point.z-position.z)<=5 &&
        !physics.traceSight(point,{...position,y:1.30},[body,playerBody]))??false;
    }
    const healthView = health ? createHealthView(host) : null;
    if(health && healthView)healthView.update(health.snapshot());
    const walletView = wallet ? createWalletView(host) : null;
    if (wallet && walletView) walletView.update(wallet.snapshot());
    let cancelDelivery = false;
    const deliveryView = deliveries ? createDeliveryView(host,()=>{ cancelDelivery=true; }) : null;
    let patientArt: ReturnType<typeof scene.addResident> | null = null;
    let patientCallId: string | null = null;
    let healthCooldown=0;
    const combat = combatEnabled ? createCombatSession() : null;
    const combatView = combat ? createCombatView(host,slot=>combatInput?.choose(slot),touchLayout ? () => combatInput?.closeWheel() : undefined) : null;
    const playerFishing = fishingEnabled ? createFishing(()=>{
      progress.fishCaught=Math.min(MAX_CATCHES,progress.fishCaught+1);
      progress.markSave();
      capturePlace();
      savePlaythrough(progress);
    }) : null;
    let playerFishingArt:ReturnType<typeof scene.addLineFishing> | undefined;
    const canUseCombat = () => !playerFishing?.state() && !paused && !changingWorld && !workshopView?.isOpen() && !dealerView?.isOpen() && !marinaView?.isOpen() && !motelView?.isOpen() && !hospitalView?.isOpen() && !marketView?.isOpen() && !document.hidden && !seated() && !(minimap?.isOpen() ?? false)
      && player.getSnapshot().locomotion === 'walking' && !playerKnockdown.active() && !transfer.active(animationTime());
    const gameCanvas=host.querySelector<HTMLCanvasElement>('canvas');
    if(combat && combatView && gameCanvas) combatInput=createCombatInput(gameCanvas,combatView,canUseCombat,combat.select,resetInputs,combat.reload);
    const combatCast: Parameters<NonNullable<typeof combat>['step']>[1] = (from,to,knock) =>
      physics.traceCombat(from,to,seated() ? undefined : player.physicsBody(),knock);
    const resolveAim = (point: {x:number;z:number}):number|null => {
      if(combat?.slot()!=='pistol'||!canUseCombat()||combatInput?.wheelOpen())return null;
      const cursor=combatInput?.point(), ground=cursor && scene.pickGround(cursor.x,cursor.y);
      return ground?pointerHeading(point,ground):null;
    };
    const debug = createDebugOverlay(host, scene.setDebugVisibility);
    if (touchLayout && query.get('debug') === '1') debug.mountTouchLauncher();
    const cameraZoom = !overview && !benchmarkLike ? createCameraZoomControls(host) : null;
    if (cameraZoom) debug.addOption('Camera zoom controls', cameraZoom.setEnabled);
    if (!overview && !benchmarkLike) debug.addOption('Traffic arrows (cyan lanes / amber turns / pink turnarounds)', enabled => {
      if (!enabled) return scene.setTrafficArrows(null);
      const { lanes, navigation } = getTrafficNavigation();
      scene.setTrafficArrows(buildArrowGeometry(authoredArrowPaths(lanes, navigation), () => .06));
    });
    const chunks = !overview && minimapImage ? createChunkOverview(document, ISLAND_BOUNDS, tileSize, minimapImage) : null;
    if (chunks) debug.addPanelContent(chunks.element);
    const performancePanel = performanceTrace && !fixedDiagnostic ? createPerformancePanel(host.ownerDocument, performanceTrace) : undefined;
    if (performancePanel) debug.addPanelContent(performancePanel.panel);
    const vehicleHint = document.createElement('p');
    vehicleHint.id = 'vehicle-hint';
    vehicleHint.setAttribute('role', 'status');
    vehicleHint.hidden = true;
    if (!overview) host.append(vehicleHint);
    let noSafeExit = false;
    let taxiExitBlocked = false;
    let nextTaxiExitCheck = 0;
    let takeoverDenied: string | null = null;
    const maxAdopted = 6;
    function releaseAdopted(id: string): void {
      const owned=adopted.get(id), car=driven.get(id);
      if (!owned || !car) return;
      if (id === GARAGE_VEHICLE_ID) {
        syncPurchasedCar();
        garage?.releaseCheckout();
      }
      adopted.delete(id);
      driven.delete(id);
      residentParking.delete(id);
      parked.get(id)?.dispose();
      parked.delete(id);
      paints.delete(id);
      try { physics.removeBody(car.body); } finally { owned.art.dispose(); }
    }
    function leaveTaxiWhenStopped(): void {
      const now = physics.getStepCount();
      if (now < nextTaxiExitCheck) return;
      const choices = traffic?.taxiDropoff();
      if (!choices) return;
      const radius = PLAYER_HALF_EXTENTS.x;
      // Prefer a supported verge/sidewalk to the other driving lane.
      const exits = [...choices].sort((a,b) => Number(surfaceAt(a) === 'asphalt') - Number(surfaceAt(b) === 'asphalt'));
      for (const spot of exits) {
        if (!streaming.isReady(tilesIn(around(spot, radius + .15)))) continue;
        if ([[0,0], [radius,0], [-radius,0], [0,radius], [0,-radius]].some(([x,z]) =>
          surfaceAt({ x: spot.x + x!, z: spot.z + z! }) === 'water')) continue;
        const position = physics.findCharacterStand(spot, PLAYER_HALF_EXTENTS);
        if (!position || !traffic?.canReachTaxi(position)) continue;
        const walker = makePlayer(position);
        let left = false;
        observeSeatChange(() => {
          if (!traffic.leaveTaxi()) { walker.dispose(); return; }
          player = walker;
          left = true;
        });
        if (!left) return;
        taxiExitBlocked = false;
        input.reset();
        return;
      }
      taxiExitBlocked = true;
      nextTaxiExitCheck = now + 30;
      traffic?.cancelTaxiExit();
    }
    function nearbyVehicle(): DriveSite | null {
      const position = player.getPose().position;
      let nearest: DriveSite | null = null, distance = VEHICLE_ENTRY_RADIUS;
      for (const site of residentParking.values()) {
        const { id } = site;
        const status = parked.get(id)?.snapshot();
        if (!status || Object.keys(status.occupants).length) continue;
        if (parked.get(id)?.getDamage().exploded) continue; // burning wreck
        const car = driven.get(id);
        const center = car ? drivenPose(car).position : { x: site.pose.position[0], z: site.pose.position[2] };
        const { x, z } = center;
        const d = Math.hypot(x - position.x, z - position.z);
        const hull = car?.body ?? parkedHulls.get(id);
        if (d >= distance || !hull || !physics.canReachBody(position, { x, y: position.y, z }, hull)) continue;
        nearest = site;
        distance = d;
      }
      return nearest;
    }
    function nearbyBoat(): Boat | undefined {
      if (seated() || playerKnockdown.active()) return;
      const p = player.getPose().position;
      const swimming = player.getSnapshot().locomotion === 'swimming';
      for (const craft of boats.values()) {
        if (craft.site.id === CHARTER_BOAT_ID && !progress.marinaCharter) continue;
        if (craft.site.id === JET_SKI_ID && !progress.jetSkiRented) continue;
        if (swimming) {
          const pose = boatPose(craft);
          if (canLeaveBoat(physics.getDrivingVelocity(craft.body))
            && boatWaterCandidates(craft).some(spot => Math.hypot(spot.x - p.x, spot.z - p.z) < 1.4)
            && physics.canReachBody(p, { ...pose.position, y:p.y }, craft.body)) return craft;
        } else if (Math.hypot(p.x - craft.site.boarding.x, p.z - craft.site.boarding.z) < 1.4
          && streaming.isReady(tilesIn(around(craft.site.boarding, .5))) && docked(craft)) return craft;
      }
    }
    function boatWaterCandidates(craft: Boat) {
      const pose = boatPose(craft);
      return vehicleExitCandidates(craft.site.definition,
        { position: [pose.position.x, pose.position.y, pose.position.z], yaw: yawOf(pose) }, 1);
    }
    const flightReady = (x: number, z: number, radius: number) => streaming.isReady(tilesIn(around({ x, z }, radius)));
    function canBoardOnFoot(): boolean {
      return !seated() && !playerKnockdown.active() && player.getSnapshot().locomotion === 'walking';
    }
    function nearbyBench(position: PhysicsPose['position']) {
      if (!canBoardOnFoot() || transfer.active(animationTime()) ||
          minimap?.isOpen() || combatInput?.wheelOpen()) return null;
      const candidate = benchSitting.nearby(position);
      return candidate && flightReady(candidate.seat.x, candidate.seat.z, .5) ? candidate : null;
    }
    function trySitOnBench(): boolean {
      const candidate = nearbyBench(player.getPose().position);
      if (!candidate) return false;
      benchSitting.sit(candidate, player.getPose().position, playerYaw);
      player.dispose();
      benchExitBlocked = false;
      input.reset();
      touch?.reset();
      return true;
    }
    function tryStandFromBench(): boolean {
      if (benchSitting.phase() !== 'seated') return false;
      for (const spot of benchSitting.exitCandidates()) {
        if (!streaming.isReady(tilesIn(around(spot, PLAYER_HALF_EXTENTS.x + .15)))) continue;
        if (surfaceAt(spot) === 'water') continue;
        const stand = physics.findCharacterStand(spot, PLAYER_HALF_EXTENTS);
        if (!stand) continue;
        benchSitting.stand(stand);
        benchExitBlocked = false;
        return true;
      }
      benchExitBlocked = true;
      return false;
    }
    function nearbyInterior(position: PhysicsPose['position']) {
      if (!allowInteriors || !canBoardOnFoot() || transfer.active(animationTime()) ||
          minimap?.isOpen() || combatInput?.wheelOpen() || !flightReady(position.x, position.z, .5)) return;
      const room = nearestEntrance(ISLAND_INTERIOR_DOORS, position);
      if (!room || physics.traceSight(position, { ...room.entrance, y: position.y }, [player.physicsBody()])) return;
      return room;
    }
    const doorBlocked = () => deliveries?.objective()?.kind === 'dropoff' || !!vehicleJobs?.active() || !!emergency?.objective() ||
      (police?.snapshot().stars ?? 0) > 0;
    const suiteLocked = (room: { id: string } | undefined) =>
      room?.id === 'motel-suite' && !progress.motelOwned;
    function nearbyDelivery(position: PhysicsPose['position']) {
      if (!deliveries || vehicleJobs?.active() || emergency?.objective() || !canBoardOnFoot() || (minimap?.isOpen() ?? false) || (combatInput?.wheelOpen() ?? false)) return null;
      const nearby=deliveries.nearby(position);
      if (!nearby || !flightReady(nearby.stop.x,nearby.stop.z,.4) ||
        physics.traceSight(position,{ ...nearby.stop,y:position.y },[player.physicsBody()])) return null;
      return nearby;
    }
    function vehicleOffer(point: { x:number; z:number }) {
      if (!vehicleJobs || vehicleJobs.active() || emergency?.objective() || deliveries?.objective()?.kind === 'dropoff') return;
      return vehicleJobs.nearest(point,job=>!garage?.suppresses(job.siteId) && !driven.has(job.siteId) &&
        !parked.get(job.siteId)?.getDamage().disabled);
    }
    function nearbyVehicleOffer(position: PhysicsPose['position']) {
      if (!canBoardOnFoot() || (minimap?.isOpen() ?? false) || (combatInput?.wheelOpen() ?? false)) return;
      const offer=vehicleOffer(position);
      if (!offer || !parkedHulls.has(offer.siteId) || !flightReady(offer.offer.x,offer.offer.z,.4) ||
        Math.hypot(position.x-offer.offer.x,position.z-offer.offer.z)>JOB_OFFER_RADIUS ||
        physics.traceSight(position,{...offer.offer,y:position.y},[player.physicsBody()])) return;
      return offer;
    }
    function readyVehicleHandover() {
      const current=mounted ? driven.get(mounted.site.id) : undefined;
      if (!current || !vehicleJobs?.active()) return null;
      const position=drivenPose(current).position;
      const {vx,vz,yawRate}=physics.getDrivingVelocity(current.body);
      if (!vehicleJobs.canHandover(current.body.id,position,Math.hypot(vx,vz),yawRate)) return null;
      return {id:current.body.id,position};
    }
    function tryTakeover(explicit: boolean): boolean {
      if (!traffic || !residents || !canBoardOnFoot()) return false;
      const position=player.getPose().position;
      const candidate=traffic.takeoverCandidates(position,explicit)[0];
      if(!candidate)return false;
      if(adopted.size>=maxAdopted || !residents.canEjectDriver()){
        takeoverDenied=candidate.id;return true;
      }
      const center=candidate.pose.position,yaw=yawOf(candidate.pose);
      const carPose={position:[center.x,center.y-candidate.halfExtents.y,center.z] as const,yaw};
      const site={ id:candidate.id, definition:candidate.definition, pose:carPose, scale:candidate.scale };
      const sideSpots=vehicleExitCandidates(site.definition,carPose,site.scale).slice(0,2);
      // Try the driver door first. A blocked door may use the other side, never water/nose/tail.
      for(const spot of sideSpots){
        if(!streaming.isReady(tilesIn(around(spot,RESIDENT_RADIUS+.15))) ||
          [[0,0],[RESIDENT_RADIUS,0],[-RESIDENT_RADIUS,0],[0,RESIDENT_RADIUS],[0,-RESIDENT_RADIUS]].some(([x,z])=>
            surfaceAt({x:spot.x+x!,z:spot.z+z!})==='water') ||
          !physics.findCharacterStand(spot,residentHalf)) continue;
        const carOwner=parkedInstance(site);
        if(!carOwner.occupy('driver',VEHICLE_DRIVER))continue;
        const startX=center.x+(spot.x-center.x)*.34, startZ=center.z+(spot.z-center.z)*.34;
        const driver=residents.prepareDriver(spot,center,{x:startX,z:startZ,footY:candidate.halfExtents.y*.68});
        if(!driver){carOwner.dispose();continue;}
        const witnessed=theftWitness(position);
        const transferred=traffic.takeOver(site.id,position,explicit);
        if(!transferred){driver.dispose();carOwner.dispose();continue;}
        const car:Driven={site,body:transferred.body,controller:carOwner.controller()!,
          halfHeight:transferred.halfExtents.y,halfExtents:transferred.halfExtents,wheelsActive:false};
        driven.set(site.id,car);
        residentParking.set(site.id,site);
        parked.set(site.id,carOwner);
        adopted.set(site.id,{art:transferred.visual,unlockStep:physics.getStepCount()+Math.ceil(DRIVER_PULL_SECONDS/PHYSICS_STEP_SECONDS)});
        physics.setDrivingVelocity(car.body,{vx:0,vz:0,yawRate:0});
        driver.start();
        mounted={site,vehicle:carOwner,pose:mountedPose(car)};
        if(witnessed)police?.wanted.report('witnessed-theft',position);
        player.dispose();
        input.reset();
        noSafeExit=false; takeoverDenied=null;
        return true;
      }
      takeoverDenied=candidate.id;
      return true;
    }

    function interactWithVehicle(explicitTakeover = false, touchOnly = false): void {
      if (!seated() && playerKnockdown.active()) return;
      if (taxiPose()) {
        taxiExitBlocked = false;
        traffic?.requestTaxiExit();
        return;
      }
      if (flight.active()) {
        const stand = flight.tryExit((spot, body) => flightReady(spot.x, spot.z, .5) && surfaceAt(spot) !== 'water'
          && !isInsideBuildingSolid(spot, PLAYER_HALF_EXTENTS.x)
          ? physics.findCharacterStand(spot, PLAYER_HALF_EXTENTS, body) : null);
        noSafeExit = !stand;
        if (stand) player = makePlayer(stand);
        return;
      }
      const boardingPoint=canBoardOnFoot()?player.getPose().position:null;
      // F149: touch boards and flies too (flight touch layout);
      // touchOnly still excludes the Shift+E takeover gesture.
      if (boardingPoint && flight.board(boardingPoint)) {
        const id=flight.id()!;
        if(police&&!stolen.has(id)){
          stolen.add(id);
          police.wanted.report('aircraft-theft',boardingPoint);
        }
        player.dispose();
        input.reset();
        noSafeExit = false;
        return;
      }
      if (canBoardOnFoot()) {
        if (!touchOnly && explicitTakeover && tryTakeover(true)) return;
        const position = player.getPose().position;
        const action = traffic?.taxiAction(position);
        const response = action === 'board' || action === 'hail' && !nearbyBoat() && !nearbyVehicle() && !traffic?.takeoverCandidates(position).length
          ? traffic?.interactWithTaxi(position) : null;
        if (response === 'boarded') {
          player.dispose();
          taxiExitBlocked = false;
          noSafeExit = false;
          input.reset();
          if (minimap && traffic) minimap.chooseDestination(traffic.setTaxiDestination,traffic.cancelTaxiDestinationSelection);
          else traffic?.cancelTaxiDestinationSelection();
          return;
        }
        if (response === 'hailed') return;
      }
      if (aboard && boat) {
        let position: PhysicsPose['position'] | null = null;
        let swimming = false;
        if (docked(boat) && streaming.isReady(tilesIn(around(boat.site.boarding, .5)))) {
          // F128 jetty deck sits above grade; probe its own height.
          position = boat.site.id === RESERVOIR_BOAT_ID
            ? physics.findCharacterStand(boat.site.boarding, PLAYER_HALF_EXTENTS,
              undefined, false, RESERVOIR.jetty.y)
            : physics.findCharacterStand(boat.site.boarding, PLAYER_HALF_EXTENTS);
          if (position && surfaceAt(position) !== 'wood') position = null;
        }
        if (!position && canLeaveBoat(physics.getDrivingVelocity(boat.body))) {
          for (const spot of boatWaterCandidates(boat)) {
            const candidate = { ...spot, y: swimCenterYAt(spot) };
            if (!isSwimmingWater(spot) || !streaming.isReady(tilesIn(around(spot, .5)))
              || !physics.isCharacterClear(candidate, PLAYER_HALF_EXTENTS)) continue;
            position = candidate;
            swimming = true;
            break;
          }
        }
        if (!position) { noSafeExit = true; return; }
        const walker = makePlayer(position, swimming);
        if (!boat.vehicle.vacate('driver', VEHICLE_DRIVER)) { walker.dispose(); return; }
        physics.setDrivingActive(boat.body, false);
        const moored = boatPose(boat);
        scene.moveVehicle(boat.site.id,[moored.position.x,moored.position.y,moored.position.z],yawOf(moored));
        player = walker;
        aboard = false;
        boat = null;
        noSafeExit = false;
        return;
      }
      const craft = nearbyBoat();
      if (craft && craft.vehicle.occupy('driver', VEHICLE_DRIVER)) {
        boat = craft;
        physics.setDrivingActive(craft.body, true);
        resetVehicleControllerMotion(craft.controller,{vx:0,vz:0,yawRate:0},yawOf(boatPose(craft)));
        player.dispose();
        aboard = true;
        noSafeExit = false;
        return;
      }
      if (mounted) {
        const { site, vehicle } = mounted;
        const car = driven.get(site.id);
        if (!car || physics.getStepCount() < (adopted.get(site.id)?.unlockStep ?? 0)) return;
        const { vx, vz, yawRate } = physics.getDrivingVelocity(car.body);
        if (Math.hypot(vx, vz) > .85 || Math.abs(yawRate) > .35) return;
        const pose = mountedPose(car);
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
          const floor=pose.position.y-PLAYER_HALF_EXTENTS.y;
          // Elevated driving sites (parking deck, quarry benches):
          // exit probes use the storey the car occupies.
          const elevatedSite=floor>.50 || floor<-.50 ? [
            { bounds: PUBLIC_PARKING.bounds, upper: parkingUpperSupport },
            { bounds: QUARRY.bounds, upper: quarryUpperSupport },
            { bounds: PALM_RIDGE.bounds, upper: palmRidgeUpperSupport },
            { bounds: RESERVOIR.bounds, upper: reservoirUpperSupport },
          ].find(site => pose.position.x>=site.bounds.min.x && pose.position.x<=site.bounds.max.x &&
            pose.position.z>=site.bounds.min.z-1.6 && pose.position.z<=site.bounds.max.z) : undefined;
          const elevated=elevatedSite!==undefined;
          const upper=elevatedSite?elevatedSite.upper(spot,floor):null;
          if(elevated && upper===null) continue;
          const position=upper===null ? physics.findCharacterStand(spot,PLAYER_HALF_EXTENTS)
            : physics.findCharacterStand(spot,PLAYER_HALF_EXTENTS,undefined,false,upper);
          if(!position) continue;
          const walker = makePlayer(position);
          if (!vehicle.vacate('driver', VEHICLE_DRIVER)) { walker.dispose(); continue; }
          physics.setDrivingActive(car.body, false);
          player = walker;
          mounted = null;
          noSafeExit = false;
          return;
        }
        noSafeExit = true;
        return;
      }
      const site = nearbyVehicle();
      if (!site) { tryTakeover(false); return; }
      const vehicle = parked.get(site.id);
      if (!vehicle?.occupy('driver', VEHICLE_DRIVER)) return;
      try {
        const position=player.getPose().position;
        const firstEntry=police&&site.id!==GARAGE_VEHICLE_ID&&site.id!==AMBULANCE_ID&&!stolen.has(site.id);
        const witnessed=firstEntry&&theftWitness(position);
        const car = startDriving(site);
        mounted = { site, vehicle, pose: mountedPose(car) };
        vehicleJobs?.boarded(site.id,car.body.id);
        if (site.id === AMBULANCE_ID && !vehicleJobs?.active() && deliveries?.objective()?.kind !== 'dropoff') emergency?.start();
        if(firstEntry)stolen.add(site.id);
        if(witnessed)police?.wanted.report('witnessed-theft',position);
        player.dispose();
      } catch (error) {
        vehicle.vacate('driver', VEHICLE_DRIVER);
        throw error;
      }
    }
    let workshopAction: WorkshopAction | null = null;
    let garageBay: 'workshop' | 'motel' = 'workshop';
    let workshopNoticeUntil = 0;
    workshopView = garage ? createWorkshopView(host, action => { workshopAction = action; }, input.reset) : null;
    let dealerAction: DealerModel | null = null;
    dealerView = garage && dealerEnabled ? createDealerView(host, model => { dealerAction = model; }, resetInputs) : null;
    const dealerNearby = (p: Point) => dealerLeaseCount > 0 && canBoardOnFoot() && !transfer.active(animationTime()) &&
      p.x < DEALERSHIP.desk.x && p.z > DEALERSHIP.showroom.min.z && Math.hypot(p.x - DEALERSHIP.desk.x, p.z - DEALERSHIP.desk.z) < DEALERSHIP.radius;
    function openDealer() {
      if (!dealerView || !garage) return;
      dealerView.update(wallet?.snapshot().balance ?? 0, Boolean(garage.snapshot().slot));
      dealerView.open();
    }
    let marinaAction: MarinaAction | null = null;
    marinaView = marinaEnabled && wallet ? createMarinaCharterView(host, action => { marinaAction = action; }, resetInputs) : null;
    let motelBuyQueued = false;
    motelView = motelEnabled && wallet ? createMotelView(host, () => { motelBuyQueued = true; }, resetInputs) : null;
    const atMotelReception = (p: Point) => canBoardOnFoot() && !transfer.active(animationTime()) &&
      Math.hypot(p.x - MOTEL.reception.x, p.z - MOTEL.reception.z) < 1.7 &&
      flightReady(MOTEL.reception.x, MOTEL.reception.z, .5);
    const refreshMotel = () => motelView?.update(wallet?.snapshot().balance ?? 0, progress.motelOwned);
    function runMotelPurchase() {
      if (!motelView?.isOpen() || !wallet || !atMotelReception(player.getPose().position)) return;
      const result = applyMotelPurchase(progress.motelOwned, wallet.spend);
      if (result.ok) {
        progress.motelOwned = true;
        progress.markSave();
        capturePlace();
        savePlaythrough(progress);
        motelView.notice('Palms Motel purchased. Your suite is the east ground-floor unit.');
      } else {
        motelView.notice(result.reason === 'unaffordable' ? 'Insufficient cash.' : 'You already own the Palms Motel.');
      }
      refreshMotel();
    }
    let hospitalTreatQueued = false;
    hospitalView = hospitalEnabled && wallet && health ? createHospitalView(host, () => { hospitalTreatQueued = true; }, resetInputs) : null;
    const atHospitalEntrance = (p: Point) => canBoardOnFoot() && !transfer.active(animationTime()) &&
      Math.hypot(p.x - HOSPITAL.entrance.x, p.z - HOSPITAL.entrance.z) < 1.9 &&
      flightReady(HOSPITAL.entrance.x, HOSPITAL.entrance.z, .5);
    const refreshHospital = () => {
      const snapshot = health?.snapshot();
      hospitalView?.update(wallet?.snapshot().balance ?? 0, snapshot?.current ?? 0, snapshot?.max ?? 100);
    };
    function runHospitalTreatment() {
      if (!hospitalView?.isOpen() || !wallet || !health || !atHospitalEntrance(player.getPose().position)) return;
      const snapshot = health.snapshot();
      const result = applyTreatment(snapshot.current, snapshot.max, wallet.spend);
      if (result.ok) {
        health.heal(result.healed);
        healthView?.update(health.snapshot());
        progress.markSave();
        capturePlace();
        savePlaythrough(progress);
        hospitalView.notice('Patched up. Health restored for $' + result.price + '.');
      } else {
        hospitalView.notice(result.reason === 'unaffordable'
          ? 'Insufficient cash for treatment.' : 'You are in perfect health.');
      }
      refreshHospital();
    }

    // F120: weekly market lease. Stalls, trucks, collision and cast exist
    // only while the market stands and the player is near the square;
    // collision leases in only while the player is clear of footprints.
    let marketBuyQueued: string | null = null;
    marketView = economyEnabled && wallet && health
      ? createMarketView(host, itemId => { marketBuyQueued = itemId; }, resetInputs) : null;
    const market = wallet && health ? createMarket(wallet.spend, amount => health.heal(amount)) : null;
    const marketPhase = () => dayNightClock
      ? sampleDayNight(dayNightClock.offset + progress.daylight).phase : 'day' as const;
    const marketForced = marketInspection || routeBenchmark || query.get('market') === '1';
    const scheduleNow = () => marketForced
      ? { weekday: 'Saturday', marketDay: true, open: true, nextMarketInDays: 0 }
      : marketSchedule(progress.worldDay, marketPhase());
    let marketLease: { dispose(): void } | null = null;
    let marketCatalog: MarketCatalogArt | undefined;
    let marketCatalogPending=false;
    let marketCast: { id: string; visual: ReturnType<typeof scene.addResident> }[] = [];
    const marketSnapshot = () => ({ ...scheduleNow(), worldDay: progress.worldDay,
      present: marketLease !== null });
    function updateMarketLease() {
      const point = getPlayerPose().position;
      const near = Math.hypot(point.x - MARKET.center.x, point.z - MARKET.center.z) < 95;
      const desired = economyEnabled && scheduleNow().open && near;
      if (desired && !marketLease) {
        if(!marketCatalog){
          if(!marketCatalogPending){marketCatalogPending=true;void prepareMarketArt().then(art=>{marketCatalog=art;}).catch(failScene);}
          return;
        }
        if (insideMarketFootprint(point, .5)) return;
        const bodies: ReturnType<typeof physics.createCuboid>[] = [];
        const art: { dispose(): void }[] = [];
        try {
          for (const site of [...MARKET_STALLS, ...MARKET_TRUCKS]) {
            const height = 'kind' in site ? 1.2 : 2.96;
            bodies.push(physics.createCuboid({ kind: 'fixed',
              position: { x: (site.bounds.min.x + site.bounds.max.x) / 2, y: height / 2,
                z: (site.bounds.min.z + site.bounds.max.z) / 2 },
              halfExtents: { x: (site.bounds.max.x - site.bounds.min.x) / 2, y: height / 2,
                z: (site.bounds.max.z - site.bounds.min.z) / 2 } }));
          }
          art.push(scene.addMarketArt(marketCatalog));
          for (const truck of MARKET_TRUCKS)
            art.push(scene.addVehicle({ id: truck.id, model: 'food-truck-3c4e0e',
              position: [truck.center.x, .035, truck.center.z], yaw: -Math.PI / 2,
              scale: [.9, .9, .9], bounds: truck.bounds }, [3.42, 2.96, 5.92]));
          marketCast = sampleMarketCast(0).map(actor => ({
            id: actor.id,
            visual: scene.addResident(actor.id, actor.vendor ? 'retail' : undefined),
          }));
        } catch (error) {
          for (const actor of marketCast) actor.visual.dispose();
          marketCast = [];
          try { for (const handle of art) handle.dispose(); }
          finally { for (const body of bodies) physics.removeBody(body); }
          throw error;
        }
        marketLease = { dispose() {
          for (const actor of marketCast) actor.visual.dispose();
          marketCast = [];
          try { for (const handle of art) handle.dispose(); }
          finally { for (const body of bodies) physics.removeBody(body); }
        } };
      } else if (!desired && marketLease) {
        marketLease.dispose();
        marketLease = null;
        if (marketView?.isOpen() && marketView.vendor()) marketView.close();
      }
    }
    const nearbyMarketVendor = (p: Point) => {
      if (!marketLease || !canBoardOnFoot() || !scheduleNow().open) return null;
      return MARKET_VENDORS.find(vendor =>
        Math.hypot(p.x - vendor.counter.x, p.z - vendor.counter.z) < 2.3) ?? null;
    };
    const atMarketSign = (p: Point) => economyEnabled && canBoardOnFoot()
      && !transfer.active(animationTime())
      && Math.hypot(p.x - MARKET.sign.x, p.z - MARKET.sign.z) < 2.4
      && flightReady(MARKET.sign.x, MARKET.sign.z, .5);
    const refreshMarket = () => {
      const snapshot = health?.snapshot();
      marketView?.update(wallet?.snapshot().balance ?? 0, snapshot?.current ?? 0,
        snapshot?.max ?? 100, scheduleNow());
    };
    function runMarketBuy(itemId: string) {
      if (!marketView?.isOpen() || !market || !health) return;
      const result = market.buy(itemId, health.snapshot());
      if (result.ok) {
        healthView?.update(health.snapshot());
        progress.markSave();
        capturePlace();
        savePlaythrough(progress);
        marketView.notice(`${result.item.name} eaten. +${result.healed} health.`);
      } else {
        marketView.notice(result.reason === 'unaffordable'
          ? 'Insufficient cash.' : result.reason === 'full'
            ? 'You are in perfect health.' : 'That is no longer available.');
      }
      refreshMarket();
    }
    const atMarina = (p: Point) => marinaPresent && canBoardOnFoot() && !transfer.active(animationTime()) &&
      p.z < CHARTER_PIER.counter.z &&
      Math.hypot(p.x - CHARTER_PIER.customer.x, p.z - CHARTER_PIER.customer.z) < 1.45;
    const charterDocked = () => {
      const craft = boats.get(CHARTER_BOAT_ID);
      return !!craft && craft !== boat && docked(craft);
    };
    const jetSkiDocked = () => {
      const craft = boats.get(JET_SKI_ID);
      return !!craft && craft !== boat && docked(craft);
    };
    const refreshMarina = () => marinaView?.update(wallet?.snapshot().balance ?? 0, progress.marinaCharter,
      charterDocked(), progress.jetSkiRented, jetSkiDocked());
    function runMarinaAction(action: MarinaAction) {
      if (!marinaView?.isOpen() || !wallet || !atMarina(player.getPose().position)) return;
      if (action === 'return' && !charterDocked()) return;
      if (action === 'return-jet-ski' && !jetSkiDocked()) return;
      if (action === 'rent-jet-ski' || action === 'return-jet-ski') {
        const jet = applyJetSkiAction(progress.jetSkiRented, action, wallet.spend);
        if (jet.ok) {
          progress.jetSkiRented = jet.rented;
          progress.markSave();
          capturePlace();
          savePlaythrough(progress);
          marinaView.notice(action === 'return-jet-ski' ? 'Jet ski returned.'
            : 'Jet ski rented. Follow the finger to its south end.');
        } else {
          marinaView.notice(jet.reason === 'unaffordable' ? 'Insufficient cash.' : 'This option is no longer available.');
        }
        refreshMarina();
        return;
      }
      const result = applyMarinaAction(progress.marinaCharter, action, wallet.spend);
      if (result.ok) {
        progress.marinaCharter = result.charter;
        progress.markSave();
        capturePlace();
        savePlaythrough(progress);
        marinaView.notice(action === 'return' ? 'Rental returned.' :
          action === 'buy' ? 'Boat purchased. Follow the pier to the private berth.' : 'Boat rented. Follow the pier to the private berth.');
      } else {
        marinaView.notice(result.reason === 'unaffordable' ? 'Insufficient cash.' : 'This option is no longer available.');
      }
      refreshMarina();
    }
    function syncPurchasedCar() {
      const owner = parked.get(GARAGE_VEHICLE_ID);
      const car = driven.get(GARAGE_VEHICLE_ID);
      if (owner && garage?.updateDealerCheckout({ integrity: owner.getDamage().integrity,
        paint: paints.get(GARAGE_VEHICLE_ID) ?? null,
        ...(car && fuelEnabled ? { fuel: Math.round(car.controller.fuel * 10_000) / 10_000 } : {}) })) progress.markSave();
    }
    function purchaseAtDealer(model: DealerModel) {
      if (!dealerView?.isOpen() || !garage || !wallet || !dealerNearby(player.getPose().position)) return;
      const offer = DEALER_OFFERS.find(option=>option.id===model);
      if (!offer) return;
      if (garage.purchase(model)) {
        progress.markSave();
        capturePlace();
        savePlaythrough(progress);
        dealerView.notice(offer.name + ' purchased. Pick it up at Beachside Workshop.');
      } else {
        dealerView.notice(garage.snapshot().slot ? 'Your garage slot is occupied.' : 'Insufficient cash.');
      }
      dealerView.update(wallet.snapshot().balance, Boolean(garage.snapshot().slot));
    }
    const atWorkshop = (p: { x:number; z:number }, radius: number) => Math.hypot(p.x - WORKSHOP.x, p.z - WORKSHOP.z) <= radius;
    // F116: the motel garage is a second access point to the same stored
    // car slot; repair and repaint stay workshop services.
    const bayPose = (bay: 'workshop' | 'motel') => bay === 'motel'
      ? { x: MOTEL.garageBay.x, z: MOTEL.garageBay.z, yaw: MOTEL.garageBay.yaw }
      : { x: WORKSHOP.x, z: WORKSHOP.z, yaw: WORKSHOP.yaw };
    const workshopCar = (bay: 'workshop' | 'motel' = 'workshop') => {
      const current = mounted && driven.get(mounted.site.id);
      if (!current || current.site.definition.id === 'sport-bike' || current.site.definition.id === 'ambulance') return null;
      const at = drivenPose(current).position;
      const inBay = bay === 'motel'
        ? progress.motelOwned && Math.hypot(at.x - MOTEL.garageBay.x, at.z - MOTEL.garageBay.z) <= 2.3
        : atWorkshop(at, WORKSHOP.radius) && Math.abs(at.x - WORKSHOP.x) < 2.75;
      if (!inBay) return null;
      const { vx, vz, yawRate } = physics.getDrivingVelocity(current.body);
      return Math.hypot(vx, vz) <= .85 && Math.abs(yawRate) <= .35 ? current : null;
    };
    const garageBlocked = () => !!vehicleJobs?.active() || !!emergency?.objective() || deliveries?.objective()?.kind === 'dropoff';
    const workshopOnFoot = (bay: 'workshop' | 'motel' = 'workshop') => canBoardOnFoot() &&
      !transfer.active(animationTime()) && garage?.snapshot().slot && !garage.snapshot().checkedOut &&
      (bay === 'motel'
        ? progress.motelOwned && Math.hypot(player.getPose().position.x - MOTEL.garageFront.x,
            player.getPose().position.z - MOTEL.garageFront.z) <= 2.6
        : atWorkshop(player.getPose().position, 4.65));
    const motelGarageOnFoot = () => progress.motelOwned && canBoardOnFoot() &&
      !transfer.active(animationTime()) &&
      Math.hypot(player.getPose().position.x - MOTEL.garageFront.x,
        player.getPose().position.z - MOTEL.garageFront.z) <= 2.6;
    const activeGarageBay = (): 'workshop' | 'motel' | null =>
      workshopCar() || workshopOnFoot() ? 'workshop'
        : workshopCar('motel') || motelGarageOnFoot() ? 'motel' : null;
    function summonGarageCar(bay: 'workshop' | 'motel' = 'workshop'): boolean {
      const home = bayPose(bay);
      return garage?.retrieve(record => {
        if (adopted.size >= maxAdopted || !flightReady(home.x, home.z, 3.65)) return false;
        const definition = LAND_CARS.find(car => car.id === record.definition)!;
        const scale = record.scale;
        const [width, height, length] = definition.size.map(d => d * scale) as [number, number, number];
        const pose = { position: [home.x, .027, home.z] as const, yaw: home.yaw };
        const position = { x: home.x, y: .027 + height/2, z: home.z };
        if (!physics.isRoadSpawnClear(position, { x:width/2+.1, y:height/2, z:length/2+.1 }, pose.yaw)) return false;
        const id = GARAGE_VEHICLE_ID;
        const site = { id, definition, pose, scale };
        const art = scene.addVehicle({ id, model: definition.model, position: pose.position, yaw: pose.yaw,
          scale: [scale,scale,scale], bounds: around(position, 3.65) }, [width,height,length]);
        try {
          const owner = parkedInstance(site, record.integrity);
          const car = startDriving(site, owner.controller()!);
          setVehicleControllerFuel(car.controller, record.fuel ?? FULL_TANK);
          physics.setDrivingActive(car.body, false);
          parked.set(id,owner);
          residentParking.set(id,site);
          adopted.set(id,{ art, unlockStep:0 });
          const paint = PAINTS.find(choice => choice.id === record.paint);
          if (paint) { paints.set(id,paint.id); scene.paintVehicle(id,paint.color); }
          return true;
        } catch (error) {
          if (adopted.has(id)) releaseAdopted(id);
          else {
            const car = driven.get(id);
            if (car) { driven.delete(id); physics.removeBody(car.body); }
            art.dispose();
          }
          throw error;
        }
      }) ?? false;
    }
    function runWorkshop(action: WorkshopAction, bay: 'workshop' | 'motel' = 'workshop'): string {
      if (!garage || garageBlocked() || (police?.snapshot().stars ?? 0) > 0) return 'Garage unavailable during a job or wanted response.';
      if (bay === 'motel' && !progress.motelOwned) return 'Buy the Palms Motel first.';
      if (action === 'retrieve') {
        if (!workshopOnFoot(bay) || !summonGarageCar(bay)) return 'Keep the garage bay clear and try again.';
        progress.markSave();
        workshopView?.close();
        return 'Car ready in the bay';
      }
      const car = workshopCar(bay), owner = mounted?.vehicle;
      if (!car || !owner) return 'Stop your car in the garage bay first.';
      const { id, definition, scale } = car.site;
      if (definition.id === 'sport-bike') return 'This bay services cars and vans.';
      if (definition.id === 'ambulance') return 'The ambulance stays at the hospital.';
      if (definition.id === 'police-cruiser') return 'The cruiser stays at Police Headquarters.';
      if (action === 'store') {
        if (!garage.canStore(id)) return 'Your garage slot is already occupied.';
        observeSeatChange(() => interactWithVehicle());
        if (mounted) return 'No safe room to get out. Reposition the car first.';
        if (!garage.store(id, { source:id, definition:definition.id, scale,
          integrity:owner.getDamage().integrity, paint:paints.get(id) ?? null,
          ...(car.controller.fuel !== FULL_TANK ? { fuel:car.controller.fuel } : {}) })) return 'Could not store this car.';
        if (adopted.has(id)) releaseAdopted(id);
        else {
          scene.hideVehicle(id);
          physics.removeBody(car.body);
          driven.delete(id);
          residentParking.delete(id);
          owner.dispose();
          parked.delete(id);
          removeParkedHull(id);
          paints.delete(id);
        }
        progress.markSave();
        workshopView?.close();
        return 'Car stored in your garage';
      }
      if (bay === 'motel') return 'Repair and paint are workshop services.';
      if (action === 'repair') return garage.repair(owner.getDamage(), owner.repair)
        ? 'Car repaired · $100' : 'Repair not needed or insufficient cash';
      const next = PAINTS.find(choice => choice.id === action);
      if (!next) return '';
      return garage.repaint(paints.get(id) ?? null, next.id, () => {
        paints.set(id,next.id);
        scene.paintVehicle(id,next.color);
      }) ? next.label + ' applied · $50' : 'Paint unchanged or insufficient cash';
    }
    function showWorkshop(bay: 'workshop' | 'motel' = 'workshop') {
      if (!workshopView || !garage) return;
      garageBay = bay;
      workshopView.setTitle(bay === 'motel' ? 'Palms Motel Garage' : 'Beachside Workshop');
      const car = workshopCar(bay), owner = mounted?.vehicle;
      const balance = wallet?.snapshot().balance ?? 0;
      if (car && owner) {
        workshopView.update(bay === 'motel'
          ? { store: garage.canStore(car.site.id) }
          : { repair: owner.getDamage().integrity < 1 && balance >= SERVICE_PRICES.repair,
            ...Object.fromEntries(PAINTS.map(p => [p.id, p.id !== paints.get(car.site.id) && balance >= SERVICE_PRICES.paint])),
            store: garage.canStore(car.site.id) },
          'Cash $' + balance + ' · Vehicle condition ' + Math.round(owner.getDamage().integrity * 100) + '%');
      } else {
        workshopView.update({ retrieve: !!workshopOnFoot(bay) }, 'Garage · ' + (garage.snapshot().slot?.definition ?? 'Empty'));
      }
    }
    let pendingFuel: FuelQuote | null = null;
    fuelView = fuelEnabled && wallet ? createFuelView(host, offer => { pendingFuel = offer; }, resetInputs) : null;
    function fuelCar(): Driven | null {
      const current = mounted && driven.get(mounted.site.id);
      if (!current || !fuelView || (police?.snapshot().stars ?? 0) > 0) return null;
      const position = drivenPose(current).position;
      return isAtFuelBay(position,physics.getDrivingVelocity(current.body)) ? current : null;
    }
    function openFuel(car: Driven) {
      if (!wallet || !fuelView) return;
      const cash = wallet.snapshot().balance;
      fuelView.open(car.controller.fuel,cash,quoteFuel(car.controller.fuel,cash));
    }
    function purchaseFuel(quote: FuelQuote) {
      const car = fuelCar();
      if (!fuelView?.isOpen() || !wallet || !car) return;
      const before = wallet.snapshot().balance;
      const filled = confirmFuel(car.controller.fuel,before,quote,wallet.spend);
      if (filled !== null) {
        setVehicleControllerFuel(car.controller, filled);
        if (car.site.id === GARAGE_VEHICLE_ID) syncPurchasedCar();
      }
      const cash = wallet.snapshot().balance;
      fuelView.offer(car.controller.fuel,cash,quoteFuel(car.controller.fuel,cash),
        filled === null ? 'Quote changed. Review the current offer.'
          : quote.kind === 'emergency' ? 'Emergency fuel added.' : 'Fuel added · $' + quote.price);
    }
    if (fuelInspection || eastDriveInspection || downtownDriveInspection || parkingDriveInspection) {
      // Inspection-only supported cars use the normal boarding and driving path.
      const definition = previewFuelVan ? LAND_CARS[2]! : LAND_CARS[0]!;
      const scale = previewFuelVan ? 1 : .84;
      const position = parkingDriveInspection ? [PUBLIC_PARKING.car.x,.027,PUBLIC_PARKING.car.z] as const
        : eastDriveInspection ? [407,.027,-139.7] as const
        : downtownDriveInspection ? [driveSpawn.x,.027,driveSpawn.z] as const
        : [fuelPreviewX,.027,fuelPreviewZ] as const;
      const id = parkingDriveInspection ? 'parking:preview' : eastDriveInspection ? 'east:preview' : downtownDriveInspection ? 'downtown:preview' : 'fuel:preview';
      const pose = { position, yaw: parkingDriveInspection ? PUBLIC_PARKING.car.yaw : eastDriveInspection ? Math.PI/2 : downtownDriveInspection ? driveSpawn.yaw : previewFuelApproach ? 0 : Math.PI };
      const site = { id, definition, pose, scale };
      const size = definition.size.map(d=>d*scale) as [number,number,number];
      const art = scene.addVehicle({id,model:definition.model,position,yaw:pose.yaw,
        scale:[scale,scale,scale],bounds:around({x:position[0],z:position[2]},4)},size);
      try {
        const owner = parkedInstance(site);
        const car = startDriving(site, owner.controller()!);
        const preview = query.get('fuel-start');
        setVehicleControllerFuel(car.controller, eastDriveInspection || downtownDriveInspection || parkingDriveInspection ? FULL_TANK : preview === 'reserve' ? 0 : preview === 'full' ? FULL_TANK : .18);
        physics.setDrivingActive(car.body,resolutionDrive);
        if (resolutionDrive) {
          owner.occupy('driver', VEHICLE_DRIVER);
          mounted = { site, vehicle: owner, pose: mountedPose(car) };
          player.dispose();
        }
        parked.set(id,owner);
        residentParking.set(id,site);
        adopted.set(id,{art,unlockStep:0});
      } catch (error) { art.dispose(); throw error; }
    }
    let playerTile = world.getTileAt(getPlayerPose().position);
    function capturePlace() {
      if (saveEnabled) syncPurchasedCar();
      if (!saveEnabled || !canBoardOnFoot() || (police?.snapshot().stars ?? 0) > 0) return;
      const p = getPlayerPose().position;
      const place = { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, worldRevision:worldDefinition.revision };
      if (!validPlace(place) || !flightReady(place.x, place.z, .5)) return;
      const old = progress.place;
      if (old && Math.hypot(place.x - old.x, place.z - old.z) < .35) return;
      const placeGround = elevatedGroundAt(place);
      const stand = placeGround !== undefined
        ? physics.findCharacterStand(place, PLAYER_HALF_EXTENTS,
          player.physicsBody(), false, placeGround)
        : physics.findCharacterStand(place, PLAYER_HALF_EXTENTS, player.physicsBody(), false);
      if (!stand || Math.abs(stand.y - p.y) > .3) return;
      progress.place = place;
      progress.markSave();
    }
    // F146: map-click teleport for fast testing. Clouds cover the
    // screen, the move happens underneath, destination collision must
    // be resident and the landing validated before they retract.
    // Wanted, jobs, money and save state are untouched; only the
    // position (and a seated road/water vehicle) moves, stationary.
    function teleportHint(): string | null {
      if (teleporting) return 'Teleporting…';
      if (flight.active()) return 'Teleport unavailable while flying — land and step out first';
      if (benchSitting.active()) return 'Stand up from the bench to teleport';
      if (playerKnockdown.active()) return 'Teleport unavailable while knocked down';
      return null;
    }
    function selectTeleportDestination(click: { x: number; z: number }): boolean {
      if (!cloudTransition || teleporting || teleportHint()) return false;
      const car = mounted ? driven.get(mounted.site.id) : undefined;
      const mode = aboard && boat ? 'boat' : car ? 'road' : 'foot';
      const yaw = yawOf(getPlayerPose());
      const corners = (point: { x: number; z: number }, halfX: number, halfZ: number) =>
        [[-1,-1],[1,-1],[-1,1],[1,1]].map(([sx, sz]) => ({
          x: point.x + sx! * halfX * Math.cos(yaw) + sz! * halfZ * Math.sin(yaw),
          z: point.z - sx! * halfX * Math.sin(yaw) + sz! * halfZ * Math.cos(yaw),
        }));
      const inBounds = (point: { x: number; z: number }) =>
        point.x > worldSource.bounds.min.x + 1 && point.x < worldSource.bounds.max.x - 1 &&
        point.z > worldSource.bounds.min.z + 1 && point.z < worldSource.bounds.max.z - 1;
      const destination = resolveTeleportPoint(click, point => {
        if (!inBounds(point)) return null;
        const surface = worldSource.surfaceAt(point).kind;
        if (mode === 'boat') {
          const half = boat!.site.half;
          // F128: a boat floats at its own water level, so the
          // reservoir boat stays off-sea and sea boats stay out.
          const level = boat!.site.berth.y + .32;
          const volume = worldSource.waterAt(point);
          return surface === 'water' && volume !== null
            && Math.abs(volume.level - level) < .1
            && corners(point, half.x, half.z)
              .every(corner => worldSource.isWater(corner)) ? 0 : null;
        }
        if (surface === 'water') return null;
        if (mode === 'road') {
          const half = car!.halfExtents;
          if (corners(point, half.x, half.z).some(corner =>
            worldSource.isWater(corner) || isInsideBuildingSolid(corner, .2))) return null;
          return { asphalt: 0, concrete: 1, dirt: 4, wood: 6, grass: 10, sand: 14, water: 99 }[surface] ?? 4;
        }
        if (isInsideBuildingSolid(point, PLAYER_HALF_EXTENTS.x + .1)) return null;
        return { asphalt: 0, concrete: 0, dirt: 1, wood: 1, sand: 2, grass: 3, water: 99 }[surface] ?? 1;
      });
      if (!destination) return false;
      teleporting = true;
      resetInputs();
      // The map dialog closes first (modal top layer), then clouds run.
      requestAnimationFrame(() => { void runTeleport(destination, mode, yaw); });
      return true;
    }
    async function runTeleport(destination: { x: number; z: number },
      mode: 'foot' | 'road' | 'boat', yaw: number): Promise<void> {
      const origin = { ...getPlayerPose().position };
      const car = mode === 'road' && mounted ? driven.get(mounted.site.id) : undefined;
      const craft = mode === 'boat' ? boat : null;
      const supportY = (point: { x: number; z: number }) =>
        elevatedGroundAt(point) ?? 0;
      const moveTo = (point: { x: number; z: number }) => {
        if (car) {
          physics.teleportDriving(car.body,
            { x: point.x, y: supportY(point) + car.halfHeight + .032, z: point.z }, yaw);
          resetVehicleControllerMotion(car.controller,{vx:0,vz:0,yawRate:0},yaw);
          car.wheelsActive = false;
          if (mounted) mounted.pose = mountedPose(car);
        } else if (craft) {
          physics.teleportDriving(craft.body,
            { x: point.x, y: craft.site.berth.y + craft.site.half.y, z: point.z }, yaw);
          resetVehicleControllerMotion(craft.controller,{vx:0,vz:0,yawRate:0},yaw);
        } else {
          player.dispose();
          player = makePlayer({ x: point.x,
            y: supportY(point) + PLAYER_HALF_EXTENTS.y + .035, z: point.z });
        }
        scene.setCameraTarget(getPlayerPose().position, cameraHeading.getYaw());
      };
      const waitForCollision = async (point: { x: number; z: number }) => {
        const tiles = () => combined(criticalTiles(), tilesIn(around(point, 6)));
        const deadline = performance.now() + 15000;
        while (!streaming.isReady(tiles()) && performance.now() < deadline)
          await new Promise(resolve => setTimeout(resolve, 50));
        return streaming.isReady(tiles());
      };
      const landingClear = (point: { x: number; z: number }): boolean => {
        if (car) return physics.isRoadSpawnClear(
          { x: point.x, y: supportY(point) + car.halfHeight + .032, z: point.z },
          car.halfExtents, yaw, car.body);
        if (craft) return true; // authored open water, checked on resolve
        const ground = elevatedGroundAt(point);
        const stand = ground !== undefined
          ? physics.findCharacterStand(point, PLAYER_HALF_EXTENTS, player.physicsBody(), false, ground)
          : physics.findCharacterStand(point, PLAYER_HALF_EXTENTS, player.physicsBody(), false);
        if (!stand) return false;
        player.dispose();
        player = makePlayer(stand);
        return true;
      };
      try {
        await cloudTransition!.run(async () => {
          moveTo(destination);
          let arrived = await waitForCollision(destination) && landingClear(destination);
          let stage = arrived ? 'destination' : 'destination-blocked';
          if (!arrived) {
            // Authored-safe but blocked by a prop/actor: search nearby
            // validated landings while still covered.
            const nearby = resolveTeleportPoint(destination,
              point => landingClearProbe(point) ? 0 : null, 36);
            if (nearby) {
              moveTo(nearby);
              arrived = await waitForCollision(nearby) && landingClear(nearby);
              stage = arrived ? 'nearby' : 'nearby-blocked';
            }
          }
          if (!arrived) {
            // Never strand the player: return to the origin, still covered.
            moveTo(origin);
            await waitForCollision(origin);
            if (mode === 'foot') landingClear(origin);
          } else if (mode === 'foot') {
            capturePlace();
          }
          lastTeleport = { destination, arrived, stage };
          resetInputs();
        });
      } finally {
        teleporting = false;
        resetInputs();
      }
      function landingClearProbe(point: { x: number; z: number }): boolean {
        if (car) return physics.isRoadSpawnClear(
          { x: point.x, y: supportY(point) + car.halfHeight + .032, z: point.z },
          car.halfExtents, yaw, car.body);
        if (craft) return worldSource.isWater(point);
        const ground = elevatedGroundAt(point);
        return (ground !== undefined
          ? physics.findCharacterStand(point, PLAYER_HALF_EXTENTS, player.physicsBody(), false, ground)
          : physics.findCharacterStand(point, PLAYER_HALF_EXTENTS, player.physicsBody(), false)) !== null;
      }
    }
    let waitingForCollision = false;
    const cameraHeading = createCameraHeading();
    let playerMotion: ResidentMotion = 'idle', playerYaw = 0, touchAimLocked = false;
    let policeTrackPrev: { x: number; z: number; yaw: number } | null = null;
    let audio: AudioSession | null = null;
    let audioControls: ReturnType<typeof createAudioControls> | null = null;
    let doorCloseAtStep = 0, engineStartAtStep = 0;
    let ambienceRefresh = 0, trafficEngineRefresh = 0;
    const propWasActive = new Map<string, boolean>();
    const spatialAudio = (point: { readonly x: number; readonly z: number }) => {
      const listener = getPlayerPose();
      const yaw = 2 * Math.atan2(listener.rotation.y, listener.rotation.w);
      const dx = point.x - listener.position.x;
      const dz = point.z - listener.position.z;
      const distance = Math.hypot(dx, dz);
      const pan = distance > .01
        ? Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance))
        : 0;
      return { distance, pan };
    };
    const engineInput = { speed: 0, throttle: 0, brake: 0 };
    const tireInput = { forwardSpeed: 0, lateralSpeed: 0, yawRate: 0, steer: 0, brake: 0, throttle: 0, surface: 'asphalt' as TireSurface };
    const transferPoint = (pose: PhysicsPose): TransferPoint => {
      const mode = seatMode();
      let y = pose.position.y - PLAYER_HALF_EXTENTS.y;
      if (mode === 'boat' && boat) y = boatPose(boat).position.y + .53;
      else if (mode === 'road' && mounted?.site.definition.id === 'sport-bike') y -= .22;
      else if (mode === 'road' || mode === 'air') y += .18;
      else if (player.getSnapshot().locomotion === 'swimming') y = pose.position.y - .1;
      return { x: pose.position.x, y, z: pose.position.z, yaw: mode ? yawOf(pose) : playerYaw };
    };
    function animationTime(alpha = 0) { return Math.max(0, physics.getStepCount() - 1 + alpha) * PHYSICS_STEP_SECONDS; }
    function observeSeatChange(action: () => void): void {
      const old = seatMode();
      const previousVehicle = mounted?.site.definition.id;
      const before = transferPoint(getPlayerPose());
      action();
      const mode = seatMode();
      const kind = mode ?? old;
      if (mode !== old && kind) {
        touch?.reset();
        const step = physics.getStepCount();
        doorCloseAtStep = 0;
        engineStartAtStep = 0;
        if (mode === 'road' && old === null) {
          if (mounted?.site.definition.id !== 'sport-bike') {
            audio?.play('carDoorOpening', .45);
            doorCloseAtStep = step + 27;
          }
          if (mounted) engineStartAtStep = step + 43;
        } else if (mode === null && old === 'road') {
          audio?.stopPlayerEngine();
          if (previousVehicle !== 'sport-bike') audio?.play('carDoorOpening', .45);
        }
        combatInput?.clear();
        if (!mode) {
          const { position } = player.getPose();
          const dx = position.x - before.x, dz = position.z - before.z;
          if (Math.hypot(dx, dz) > .12) playerYaw = Math.atan2(dx, dz);
        }
        transfer.begin(mode ? 'enter' : 'exit', kind, animationTime(), before);
      }
    }
    let realLoadBenchmark: ReturnType<typeof createRealLoadBenchmark> | undefined;
    // Shared session atmosphere clock (same controller as city play),
    // owned by the playthrough so interior/death/arrest exterior
    // restarts resume outdoor weather time instead of resetting it.
    const atmosphereClock = progress.atmosphereClock;
    let marketCycle = Math.floor(((dayNightClock?.offset ?? 0) + progress.daylight) / 480);
    const clock = createFixedStepClock(() => {
      if (changingWorld) return false;
      waitingForCollision = !streaming.isReady(criticalTiles());
      if (performanceTrace?.active()) performanceTrace.collisionWait(waitingForCollision);
      if (waitingForCollision) return false;
      for (const shop of activeShops) progress.retail.advanceVisit(shop, PHYSICS_STEP_SECONDS, retailGap(shop));
      const thunder = atmosphereClock.advance(PHYSICS_STEP_SECONDS);
      if (thunder) audio?.playThunder(thunder);
      const base = fixedDiagnostic ? routeMovement(BENCHMARK_ROUTE_STEPS) : realLoadBenchmark?.movement() ?? input.getSnapshot();
      const actions = touch?.movement(base) ?? base;
      const axes = movementAxes(actions);
      const walkingHeading = !seated() ? cameraHeading.getYaw() : 0;
      let walkingAxes = walkingHeading ? {
        horizontal: axes.horizontal * Math.cos(walkingHeading) - axes.forward * Math.sin(walkingHeading),
        forward: axes.horizontal * Math.sin(walkingHeading) + axes.forward * Math.cos(walkingHeading),
      } : axes;
      if (benchSitting.active()) {
        const benchEvent = benchSitting.step(PHYSICS_STEP_SECONDS,
          Math.hypot(axes.horizontal, axes.forward));
        if (benchEvent === 'stand-requested') tryStandFromBench();
        else if (benchEvent === 'stood') {
          // Recreate the walker at the validated exit pose; the held
          // movement that asked to stand walks on from here.
          const exit = benchSitting.exitPose()!;
          player = makePlayer(exit.position);
          playerYaw = exit.yaw;
          const heading = cameraHeading.getYaw();
          walkingAxes = {
            horizontal: axes.horizontal * Math.cos(heading) - axes.forward * Math.sin(heading),
            forward: axes.horizontal * Math.sin(heading) + axes.forward * Math.cos(heading),
          };
        }
        if (benchSitting.active()) playerYaw = benchSitting.pose()?.yaw ?? playerYaw;
      }
      if (playerFishing?.state())
        playerFishing.step(PHYSICS_STEP_SECONDS,getPlayerPose().position,
          canBoardOnFoot() && !minimap?.isOpen() && !combatInput?.wheelOpen() && Math.hypot(axes.horizontal,axes.forward)<.15);
      const aiming = combatInput?.aim() ?? false;
      // A +yaw rotates local +Z toward the driver's left.
      const steer = -axes.horizontal;
      const car = mounted ? driven.get(mounted.site.id) : undefined;
      let fuelOrigin: PhysicsPose['position'] | undefined;
      let routeEntry: { x:number; z:number; speed:number } | undefined;
      const walkingFrom = !seated() ? player.getPose().position : null;
      if (flight.active()) {
        const flightThrottle = Number(actions.moveUp) - Number(actions.moveDown);
        flight.step({ throttle: flightThrottle, turn: steer,
          lift: combinedLift(
            Number(input.isLiftPressed()) - Number('sprint' in actions && actions.sprint),
            touch?.lift() ?? 0) }, PHYSICS_STEP_SECONDS, flightReady);
        const pilot = flight.pilotState();
        if (audio && pilot) audio.updateCraft({
          kind: pilot.id === PLANE_ID ? 'plane' : 'helicopter',
          speed: pilot.speed,
          throttle: flightThrottle,
          verticalSpeed: pilot.verticalSpeed,
          grounded: pilot.grounded,
        }, PHYSICS_STEP_SECONDS);
      } else if (car) {
        const pose = drivenPose(car);
        if (fuelEnabled && car.controller.fuel > 0) fuelOrigin = pose.position;
        const actual = physics.getDrivingVelocity(car.body);
        // The chassis remains an upright planar arcade body. Use the
        // highest supported end of its footprint on the incline, so the
        // bumper does not meet the ramp as a wall. Stay on the floor used
        // to enter the structure (the lower court is a separate storey).
        const p=pose.position;
        const elevatedSite=[
          { bounds: PUBLIC_PARKING.bounds,
            drive: (point: {x:number,z:number}) => parkingDriveSupport(point,p.y) },
          { bounds: QUARRY.bounds,
            drive: (point: {x:number,z:number}) =>
              quarryDriveSupport(point,p.y-car.halfHeight-.032) },
          { bounds: PALM_RIDGE.bounds,
            drive: (point: {x:number,z:number}) =>
              palmRidgeDriveSupport(point,p.y-car.halfHeight-.032) },
          { bounds: RESERVOIR.bounds,
            drive: (point: {x:number,z:number}) =>
              reservoirDriveSupport(point,p.y-car.halfHeight-.032) },
        ].find(site => p.x>=site.bounds.min.x-3&&p.x<=site.bounds.max.x+3&&
          p.z>=site.bounds.min.z-4&&p.z<=site.bounds.max.z+3);
        if(elevatedSite){
          const yaw=yawOf(pose), span=car.halfExtents.z+.15;
          const supports=[p, {x:p.x+span*Math.sin(yaw),z:p.z+span*Math.cos(yaw)},
            {x:p.x-span*Math.sin(yaw),z:p.z-span*Math.cos(yaw)}]
            .map(point=>elevatedSite.drive(point)).filter((y):y is number=>y!==null);
          const base=supports.length ? Math.max(...supports) : 0;
          if (supports.length || p.y>.035 || insideQuarryPit(p) || insidePalmRidge(p) || insideReservoir(p))
            physics.setDrivingHeight(car.body,car.halfHeight+base+.032);
        }
        const locked = physics.getStepCount() < (adopted.get(car.site.id)?.unlockStep ?? 0);
        const speed = resolutionDrive ? Math.hypot(actual.vx, actual.vz) : 0;
        const pilot = resolutionDrive && driveBenchmark?.driving()
          ? resolutionDriveControls(p.x, p.z, yawOf(pose), speed, groundComparison ? GROUND_DRIVE_TARGET_MPS : undefined) : undefined;
        if (pilot) routeEntry = { x: p.x, z: p.z, speed };
        const throttle = resolutionDrive ? pilot?.throttle ?? 0 : locked || fuelView?.isOpen() ? 0 : Number(actions.moveUp);
        const brake = resolutionDrive ? pilot?.brake ?? 0 : locked ? 1 : fuelView?.isOpen() ? 0 : Number(actions.moveDown);
        // F149: shared controller, original order preserved. Entering
        // resets the per-wheel model from the body's actual motion so
        // nothing jumps; collision-resolved velocity/heading stay
        // authoritative via sync. Power is damage x fuel from the
        // pre-step state; fuel is charged after physics for the exact
        // resolved distance (fuelMetres 0 here), and the damage
        // countdown runs after contacts resolve (deferred), exactly
        // as the pre-controller sequence did.
        if (!car.wheelsActive) {
          resetVehicleControllerMotion(car.controller, actual, yawOf(pose));
          car.wheelsActive = true;
        }
        syncVehicleController(car.controller, {
          x: pose.position.x, y: pose.position.y, z: pose.position.z,
          yaw: yawOf(pose), ...actual,
        });
        stepVehicleController(car.controller, {
          throttle, brake,
          steer: resolutionDrive ? pilot?.steer ?? 0 : locked ? 0 : steer,
        }, PHYSICS_STEP_SECONDS, {
          integratePosition: false, fuelEnabled, fuelMetres: 0,
          deferDamageCountdown: true,
          sampleWheel: (x, z) => sampleWheelGround({ x, z },
            drivingParkingPads, surfaceAt, curbHeightAt,
            atmosphereClock.weather.asphaltWetness),
        });
        physics.setDrivingVelocity(car.body, {
          vx: car.controller.vx, vz: car.controller.vz,
          yawRate: car.controller.yawRate,
        });
        if (audio) {
          if (mounted!.vehicle.getDamage().disabled) audio.stopPlayerEngine();
          else {
            const yaw = yawOf(pose);
            engineInput.speed = actual.vx * Math.sin(yaw) + actual.vz * Math.cos(yaw);
            engineInput.throttle = throttle;
            engineInput.brake = brake;
            audio.updatePlayerEngine(engineInput, PHYSICS_STEP_SECONDS);
            tireInput.forwardSpeed = engineInput.speed;
            tireInput.lateralSpeed = actual.vx * Math.cos(yaw) - actual.vz * Math.sin(yaw);
            tireInput.yawRate = actual.yawRate;
            tireInput.steer = steer;
            tireInput.brake = brake;
            tireInput.throttle = throttle;
            tireInput.surface = drivingSurface(pose.position);
            audio.updateTires(tireInput, PHYSICS_STEP_SECONDS);
          }
        }
      } else if (aboard && boat) {
        // Shared controller boating step. Original boats/jet skis have
        // no fuel or damage system (city craft do; see F149 notes), so
        // fuel is disabled and impacts are never fed: power stays 1
        // and the step is the raw boating step as before.
        const pose = boatPose(boat);
        syncVehicleController(boat.controller, {
          x: pose.position.x, y: pose.position.y, z: pose.position.z,
          yaw: yawOf(pose), ...physics.getDrivingVelocity(boat.body),
        });
        stepVehicleController(boat.controller, {
          throttle: Number(actions.moveUp), brake: Number(actions.moveDown),
          steer,
        }, PHYSICS_STEP_SECONDS, {
          integratePosition: false, fuelEnabled: false,
          deferDamageCountdown: true,
        });
        physics.setDrivingVelocity(boat.body, {
          vx: boat.controller.vx, vz: boat.controller.vz,
          yawRate: boat.controller.yawRate,
        });
        if (audio) {
          const yaw = yawOf(boatPose(boat));
          audio.updateCraft({
            kind: boat.site.kind,
            speed: boat.controller.vx * Math.sin(yaw) + boat.controller.vz * Math.cos(yaw),
            throttle: Number(actions.moveUp) - Number(actions.moveDown),
          }, PHYSICS_STEP_SECONDS);
        }
      } else if (!mounted && !taxiPose() && !benchSitting.active()) {
        for (const parkedCar of driven.values()) parkedCar.wheelsActive = false;
        if (playerKnockdown.active() && (() => {
          const centre = player.getPose().position;
          // Prone capsule half height is radius + .08 = .43.
          const half = playerKnockdown.snapshot().prone
            ? .43 : PLAYER_HALF_EXTENTS.y;
          return isSwimmableAt(worldSource, centre, centre.y, centre.y - half);
        })()) {
          // Knocked into water: hand control back to the swimming controller.
          playerKnockdown.reset();
          physics.setCharacterProne(player.physicsBody(), false);
        }
        if (playerKnockdown.active()) {
          // Movement input is ignored while down; recovery waits for room
          // to stand, and the capsule follows the reaction's prone phase.
          const away = playerKnockdown.snapshot().away;
          const down = playerKnockdown.step(PHYSICS_STEP_SECONDS,
            () => physics.canCharacterStand(player.physicsBody(), away));
          physics.setCharacterProne(player.physicsBody(), down.prone, away);
          physics.setCharacterVelocity(player.physicsBody(), { x: 0, z: 0 });
          playerYaw = down.yaw;
        } else {
          player.step(walkingHeading ? { ...actions, axes: walkingAxes } : actions, aiming ? AIM_PACE : 1);
        }
      }
      if (traffic) traffic.beforeStep(trafficBlockers(true,true).concat(police?.blockers()??[]), PHYSICS_STEP_SECONDS);
      police?.beforeStep(PHYSICS_STEP_SECONDS,(point,radius)=>flightReady(point.x,point.z,radius));
      const physicsStart = performanceTrace?.active() ? performance.now() : undefined;
      physics.step();
      if (physicsStart !== undefined) performanceTrace?.cpu('physics', physicsStart);
      const stepped = physics.getStepCount();
      if (car && routeEntry) {
        const { position: p } = drivenPose(car);
        const v = physics.getDrivingVelocity(car.body);
        driveBenchmark?.routeStep({ x: p.x, z: p.z, speed: Math.hypot(v.vx, v.vz) },
          world.getTileAt(p).id, routeEntry);
      }
      if (car && fuelOrigin && car.controller.fuel > 0) {
        const end = drivenPose(car).position;
        chargeVehicleControllerFuel(car.controller,
          Math.hypot(end.x - fuelOrigin.x, end.z - fuelOrigin.z), fuelEnabled);
      }
      if (audio && doorCloseAtStep > 0 && stepped >= doorCloseAtStep) {
        audio.play('carDoorClosing', .4);
        doorCloseAtStep = 0;
      }
      if (audio && engineStartAtStep > 0 && stepped >= engineStartAtStep) {
        if (mounted && seatMode() === 'road') {
          audio.play('engineStartup', .42);
          // F076: the procedural engine idles on after the startup clip.
          audio.startPlayerEngine(mounted.site.definition.id);
        }
        engineStartAtStep = 0;
      }
      if(car && (police || residents)){
        const impact=physics.getDrivingImpact(car.body);
        const position=drivenPose(car).position;
        if(impact.speed>=4) residents?.reportCrash(position, impact.bodies);
        if(police && impact.speed>1.15){
          const residentDown=residents?.roadKnockdown(impact.bodies,position);
          const officerDown=police.roadKnockdown(impact.bodies,position);
          if(residentDown || officerDown)police.wanted.report('run-over',position);
        }
      }
      const roadImpact=walkingFrom && player.getSnapshot().locomotion==='walking'
        ? physics.getWalkerRoadImpact(player.physicsBody()) : null;
      if(roadImpact && playerKnockdown.trigger(roadImpact)){
        playerYaw=playerKnockdown.snapshot().yaw;
        combatInput?.clear();
      }
      if(health){
        healthCooldown=Math.max(0,healthCooldown-PHYSICS_STEP_SECONDS);
        if(healthCooldown===0){
          const impact=car ? physics.getDrivingImpact(car.body).speed : roadImpact?.speed ?? 0;
          const healthLost=health.damage(impactHealthCost(impact,Boolean(car)));
          if(healthLost>0){
            audio?.playPlayerHurt(healthLost);
            healthCooldown=.65;
            healthView?.update(health.snapshot());
          }
        }
      }
      if (audio) {
        const collisionBody = car?.body ?? (aboard ? boat?.body : undefined);
        const collision = collisionBody ? physics.getDrivingImpact(collisionBody) : null;
        let propSounded = false;
        for (const prop of interactiveProps) {
          const active = physics.isPropActive(prop.body);
          const speed = propImpactSoundSpeed({
            wasActive: propWasActive.get(prop.id) ?? false, active,
            ownHit: collision?.bodies.includes(prop.body) ?? false,
            collisionSpeed: collision?.speed ?? 0,
          });
          if (speed !== null) {
            audio.playImpact({
              speed,
              material: propImpactMaterial(prop.definition.id),
              ...spatialAudio(physics.getPose(prop.body).position),
            });
            propSounded = true;
          }
          propWasActive.set(prop.id, active);
        }
        if (collision && collision.speed >= 1.4 && !propSounded) {
          const trafficBodyIds = new Set((traffic?.snapshot().live ?? []).map(actor => actor.bodyId));
          const vehicleHit = collision.bodies.some(body =>
            trafficBodyIds.has(body.id)
            || [...driven.values()].some(actor => actor.body === body)
            || [...parkedHulls.values()].includes(body));
          audio.playImpact({
            speed: collision.speed,
            material: vehicleHit ? 'vehicle' : 'structure',
            distance: 0,
            pan: 0,
          });
        }
      }
      playerMotion = 'idle';
      if (playerKnockdown.active()) playerYaw = playerKnockdown.snapshot().yaw;
      else if (walkingFrom) {
        const position = player.getPose().position;
        const dx = position.x - walkingFrom.x, dz = position.z - walkingFrom.z;
        if (Math.hypot(dx, dz) > .005) {
          playerYaw = Math.atan2(dx, dz);
          playerMotion = !aiming && 'sprint' in actions && actions.sprint ? 'run' : 'walk';
        }
      }
      if (combat && combatInput) {
        combat.step(PHYSICS_STEP_SECONDS,combatCast);
        for (const event of combat.drainEvents())
          if (event === 'reload-started') audio?.play('gunReload', .5);
        if(touch?.takeReload() && canUseCombat())combat.reload();
        if(walkingFrom && canUseCombat()){
          const position=player.getPose().position;
          const fireAt=(ground:{x:number;z:number},aimed:boolean)=>{
            if(!combat.fire(position,ground,aimed,combatCast))return;
            playerYaw=pointerHeading(position,ground)??playerYaw;
            if (combat.slot() === 'pistol') {
              audio?.play('gunShot', .58);
              const lastShot = combat.snapshot().last;
              if (lastShot?.blocked) audio?.playBulletImpact(spatialAudio(lastShot.end));
            }
            if(police&&combat.slot()==='pistol')police.wanted.pistol(position,combat.snapshot().last?.npc===true);
          };
          const aim=resolveAim(position);
          if(aim!==null)playerYaw=aim;
          const trigger=combatInput.takeShot();
          const ground=trigger && scene.pickGround(trigger.point.x,trigger.point.y);
          if(trigger && ground)fireAt(ground,trigger.aiming);
          // Touch fire shoots along the camera heading with a soft lock on
          // people in the cone; holding Fire repeats at the weapon's pace.
          if(touch && combat.slot()!=='hands'){
            const officer=police?.snapshot().officer;
            const candidates=[...(residents?.snapshot().live.filter(actor=>!actor.driver) ?? []),
              ...(officer?[officer.position]:[])];
            const target=touchAimTarget(position,cameraHeading.getYaw(),candidates,aiming,
              combat.slot()==='snowball'?10:18);
            touchAimLocked=target.locked;
            if(aiming||touch.fireHeld())playerYaw=target.heading;
            if(touch.fireHeld())fireAt(target.point,aiming);
          }else touchAimLocked=false;
        }else touchAimLocked=false;
      }
      traffic?.afterStep();
      if (audio && traffic) {
        for (const event of traffic.takeImpactEvents()) {
          audio.playImpact({ speed: event.speed, material: 'vehicle', ...spatialAudio(event) });
        }
      }
      if (taxiPose()) leaveTaxiWhenStopped();
      if (residents) {
        const walker = walkingFrom && !playerKnockdown.active() && player.getSnapshot().locomotion === 'walking' ? (() => {
          const {right,up}=scene.getGroundDirections();
          const { horizontal: across, forward: along } = walkingAxes;
          return { ...player.getPose().position, dx: across*right.x+along*up.x, dz: across*right.z+along*up.z,
            sprint: !aiming && 'sprint' in actions && actions.sprint === true };
        })() : undefined;
        const vehicles: ResidentVehicleHazard[] = [...(traffic?.pedestrianVehicles() ?? []), ...[...driven.values()].map(car => ({
          ...drivenPose(car).position, ...physics.getDrivingVelocity(car.body),
          halfWidth:car.halfExtents.x,halfLength:car.halfExtents.z, player:car.site.id===mounted?.site.id,
        }))];
        // Save-off visual fixture uses the real resident simulation and art.
        if(!streetPreviewPlayed && streetReactionPreview && reactionInspection && stepped>=90){
          const actor=residents.snapshot().live[0];
          if(actor){
            if(streetReactionPreview==='phone') residents.reportCrash(reactionInspection.player);
            if(streetReactionPreview==='dodge'){
              const dx=actor.x-reactionInspection.player.x,dz=actor.z-reactionInspection.player.z;
              const n=Math.hypot(dx,dz);
              if(n>.01)vehicles.push({x:actor.x-4*dx/n,z:actor.z-4*dz/n,vx:4*dx/n,vz:4*dz/n,
                halfWidth:.85,halfLength:2,player:true});
            }
            streetPreviewPlayed=true;
          }
        }
        residents.step(PHYSICS_STEP_SECONDS,residentHazards(),residentGroundReady,{...(walker?{walker}:{}),vehicles});
      }
      wildlife?.step(PHYSICS_STEP_SECONDS,wildlifeReady);
      const impacts = new Map<string, number>();
      for (const actor of driven.values()) {
        const impact = physics.getDrivingImpact(actor.body);
        impacts.set(actor.site.id, Math.max(impacts.get(actor.site.id) ?? 0, impact.speed));
        // A struck, never-entered parked car has a fixed hull. Transfer the
        // impact estimate to its resident health without making it dynamic.
        for (const [id, site] of residentParking) {
          const hull = parkedHulls.get(id) ?? (id !== mounted?.site.id ? driven.get(id)?.body : undefined);
          if (hull && impact.bodies.includes(hull)) impacts.set(id, Math.max(impacts.get(id) ?? 0,
            impact.speed * actor.controller.definition.massKg / vehicleMass(site)));
        }
      }
      for (const [id, impact] of impacts) parked.get(id)?.applyImpact(impact);
      // F114/F149: smoking resident vehicles explode after 20 s of
      // smoking; the shared controller countdown runs here, after
      // this step's impacts, in parked-map order as before (a chain
      // hit on a later neighbour starts counting this same step).
      for (const [id, vehicle] of parked) {
        const events = vehicle.stepDamageEvents(PHYSICS_STEP_SECONDS);
        if (events.includes('wreck-expired')) wreckExpiredPending.add(id);
        if (!events.includes('exploded')) continue;
        const site = residentParking.get(id);
        const actor = driven.get(id);
        const pose = actor ? drivenPose(actor).position
          : site ? { x: site.pose.position[0], z: site.pose.position[2] } : null;
        if (!pose) continue;
        const playerPose = getPlayerPose().position;
        const distance = Math.hypot(pose.x - playerPose.x, pose.z - playerPose.z);
        audio?.playExplosion(distance);
        const blast = explosionPlayerDamage(distance);
        if (blast > 0 && health) {
          const lost = health.damage(blast);
          if (lost > 0) { audio?.playPlayerHurt(lost); healthView?.update(health.snapshot()); }
        }
        residents?.reportCrash(pose);
        // Chain reaction: neighbours take a heavy hit and may start
        // smoking, which starts their own 20 s countdown.
        for (const [otherId, other] of parked) {
          if (otherId === id || other.getDamage().exploded) continue;
          const otherSite = residentParking.get(otherId);
          const otherActor = driven.get(otherId);
          const otherPose = otherActor ? drivenPose(otherActor).position
            : otherSite ? { x: otherSite.pose.position[0], z: otherSite.pose.position[2] } : null;
          if (otherPose && Math.hypot(otherPose.x - pose.x, otherPose.z - pose.z) <= 7)
            other.applyImpact(14);
        }
      }
      for (const id of wreckExpiredPending) {
        if (mounted?.site.id === id) continue; // never despawn under the player
        wreckExpiredPending.delete(id);
        if (parked.get(id)?.getDamage().exploded) {
          if (vehicleJobs?.active()?.job.siteId === id)
            vehicleJobs.fail('Vehicle lost. Pick another job.');
          if (id === AMBULANCE_ID || id === CRUISER_ID)
            wreckRespawnSuppressed.add(id);
          despawnWreck(id);
        }
      }
      const attempt=vehicleJobs?.active();
      if (attempt?.vehicle !== null && attempt?.vehicle !== undefined) {
        const car=driven.get(attempt.job.siteId);
        if (car?.body.id!==attempt.vehicle) vehicleJobs?.fail('Vehicle lost. Pick another job.');
        else if (parked.get(attempt.job.siteId)?.getDamage().disabled)
          vehicleJobs?.fail('Vehicle disabled. Pick another job.');
      }
      vehicleJobs?.step(PHYSICS_STEP_SECONDS);
      deliveries?.step(PHYSICS_STEP_SECONDS);
      if (emergency?.objective()) {
        emergency.step(PHYSICS_STEP_SECONDS);
        const ambulanceDamage = parked.get(AMBULANCE_ID)?.getDamage();
        if (ambulanceDamage?.disabled || ambulanceDamage?.exploded) {
          emergency.fail('Ambulance disabled. Shift ended; a fresh ambulance waits at the hospital.');
        } else if (mounted?.site.id === AMBULANCE_ID) {
          const car = driven.get(AMBULANCE_ID);
          if (car) {
            const pose = drivenPose(car).position;
            const { vx, vz } = physics.getDrivingVelocity(car.body);
            const result = emergency.interact(pose, Math.hypot(vx, vz));
            if (result === 'delivered') { progress.markSave(); capturePlace(); savePlaythrough(progress); }
          }
        }
      }
      // A cancellation and a queued E in the same step must not re-open the job.
      if (workshopAction) {
        const action = workshopAction;
        workshopAction = null;
        if (workshopView?.isOpen()) {
          workshopView.notice(runWorkshop(action, garageBay));
          workshopNoticeUntil = stepped + 180;
          if (workshopView.isOpen()) showWorkshop(garageBay);
        }
      }
      if (fuelView?.isOpen() && !fuelCar()) { fuelView.close(); pendingFuel = null; }
      if (pendingFuel) { const offer = pendingFuel; pendingFuel = null; purchaseFuel(offer); }
      if (workshopNoticeUntil && stepped >= workshopNoticeUntil) { workshopView?.notice(''); workshopNoticeUntil = 0; }
      if (dealerAction) {
        const model = dealerAction;
        dealerAction = null;
        purchaseAtDealer(model);
      }
      if (marinaAction) { const action = marinaAction; marinaAction = null; runMarinaAction(action); }
      if (motelBuyQueued) { motelBuyQueued = false; runMotelPurchase(); }
      if (hospitalTreatQueued) { hospitalTreatQueued = false; runHospitalTreatment(); }
      const cancelled=cancelDelivery;
      if (cancelled) { if (!emergency?.cancel() && !vehicleJobs?.cancel()) deliveries?.cancel(); cancelDelivery=false; }
      const tap = touch?.takeCommand();
      const keyInteract = input.takeInteract();
      if (tap === 'exit' && !keyInteract && (mounted || aboard) && !cancelled) {
        observeSeatChange(() => interactWithVehicle(false,true));
      } else if ((keyInteract || tap === 'interact' || (tap === 'exit' && benchSitting.active())) && !cancelled && !overview && !benchmarkLike) {
        const point = getPlayerPose().position;
        const offer = nearbyVehicleOffer(point);
        if (benchSitting.active()) tryStandFromBench();
        else if (canBoardOnFoot() && orangeSpill?.interact(point)) { /* Optional local help, no wallet change. */ }
        else if (playerFishing && canBoardOnFoot() && !transfer.active(animationTime()) &&
          playerFishing.interact(fishingSpotAt(point),point,point.y)) { combatInput?.clear(); }
        else if (marinaView && atMarina(point)) { refreshMarina(); marinaView.open(); }
        else if (motelView && atMotelReception(point)) { refreshMotel(); motelView.open(); }
        else if (hospitalView && atHospitalEntrance(point)) {
          refreshHospital(); hospitalView.open();
          if (deathNotice) { hospitalView.notice(deathNotice); deathNotice = null; }
        }
        else if (marketView && nearbyMarketVendor(point)) {
          marketView.open(nearbyMarketVendor(point)!.id); refreshMarket();
        }
        else if (marketView && atMarketSign(point) && !scheduleNow().open) {
          marketView.open(null); refreshMarket();
        }
        else if (dealerView && dealerNearby(point)) openDealer();
        else if (offer && vehicleJobs?.accept(offer,point)) { /* The next E boards normally. */ }
        else if (!(nearbyDelivery(point) && deliveries?.interact(point))) {
          const room = nearbyInterior(point);
          const pumpCar = fuelCar();
          if (pumpCar && (!keyInteract || !('sprint' in actions && actions.sprint))) {
            openFuel(pumpCar);
          } else if (workshopView && (!keyInteract || !('sprint' in actions && actions.sprint)) && activeGarageBay() &&
            !garageBlocked() && (police?.snapshot().stars ?? 0) === 0) {
            showWorkshop(activeGarageBay()!);
            resetInputs();
            workshopView.open();
          } else if (room && !doorBlocked() && !suiteLocked(room)) {
            const returnTo = physics.findCharacterStand(point, PLAYER_HALF_EXTENTS, player.physicsBody(), false);
            const interior = returnTo && getIslandInterior(room.id);
            if (returnTo && interior) {
              resetInputs();
              if (dayNight?.running) progress.daylight += lightTime / 1000;
              capturePlace();
              savePlaythrough(progress);
              void changeWorld({ room: interior, returnTo });
            }
          } else if (!room) {
            // A bench in prompt range wins over a parked car or taxi
            // hail beside it; boarding a boat or a stopped taxi and
            // every service above keep priority.
            if (nearbyBench(point) && !nearbyBoat() && traffic?.taxiAction(point) !== 'board'
              && trySitOnBench()) { /* Seated; E or movement stands. */ }
            else {
              const handover=readyVehicleHandover();
              observeSeatChange(() => interactWithVehicle(keyInteract && 'sprint' in actions && actions.sprint === true, !keyInteract));
              if (handover && !mounted) vehicleJobs?.handover(handover.id,handover.position);
            }
          }
        }
      }
      if(police){
        // F124: restricted grounds. Edge trigger plus re-report
        // once the stars decayed while staying inside; the height
        // gate keeps a high overflight legal.
        const pose = getPlayerPose().position;
        const inside = pose.y < 3 && insideCoastGuardGrounds(pose);
        if (inside && (!coastGuardInside || police.snapshot().stars === 0))
          police.wanted.report('trespass', pose);
        coastGuardInside = inside;
        // F126: the fenced cruiser yard is restricted like the
        // coast guard grounds; the visitor lot and plaza are public.
        const inYard = pose.y < 3 && insideCruiserYard(pose);
        if (inYard && (!cruiserYardInside || police.snapshot().stars === 0))
          police.wanted.report('trespass', pose);
        cruiserYardInside = inYard;
        const body = flight.pilotBody() ?? (aboard ? boat?.body : undefined) ??
          (mounted ? driven.get(mounted.site.id)?.body : undefined) ??
          traffic?.taxiPassengerBody() ?? (!seated()?player.physicsBody():undefined);
        const hit=police.afterStep(PHYSICS_STEP_SECONDS,{point:getPlayerPose().position,body});
        if(police.snapshot().arrest.arrested && !changingWorld && !currentRoom)
          void respawnAfterArrest(police.snapshot().stars);
        if(hit){
          audio?.play('gunShot',.44);
          const hitLost=health ? health.damage(hit) : 0;
          if(hitLost>0){audio?.playPlayerHurt(hitLost);healthView?.update(health!.snapshot());}
        }
      }
      const audioStart = audio && performanceTrace?.hasFrame() ? performance.now() : undefined;
      if (audio) {
        if (!car) audio.updateTires(null, PHYSICS_STEP_SECONDS);
        if (!aboard && !flight.active()) audio.updateCraft(null, PHYSICS_STEP_SECONDS);
        {
          const pose = getPlayerPose().position;
          const moved = walkingFrom
            ? Math.hypot(pose.x - walkingFrom.x, pose.z - walkingFrom.z) > .005
            : false;
          audio.updatePlayerFeedback({
            locomotion: seated() ? 'seated' : player.getSnapshot().locomotion,
            moving: moved,
            y: pose.y,
          }, PHYSICS_STEP_SECONDS);
        }
        const walking = !seated() && player.getSnapshot().locomotion === 'walking'
          && (playerMotion === 'walk' || playerMotion === 'run');
        audio.updateFootsteps({
          motion: walking ? playerMotion : 'idle',
          seconds: animationTime(),
          surface: worldSource.surfaceAt(getPlayerPose().position,
            getPlayerPose().position.y - PLAYER_HALF_EXTENTS.y).kind as ReturnType<typeof surfaceAt>,
        });
        // F076: simplified traffic engine voices, refreshed at 10 Hz.
        trafficEngineRefresh -= PHYSICS_STEP_SECONDS;
        if (trafficEngineRefresh <= 0) {
          trafficEngineRefresh = .1;
          const listener = getPlayerPose().position;
          audio.updateTrafficEngines((traffic?.engineSources() ?? []).map(source => ({
            id: source.id, vehicleId: source.vehicleId, speed: source.speed,
            distance: Math.hypot(source.x - listener.x, source.z - listener.z),
          })));
        }
        // Blocked traffic honks after 3 s, then every 4 s until free.
        {
          const listener = getPlayerPose();
          const yaw = 2 * Math.atan2(listener.rotation.y, listener.rotation.w);
          audio.updateBlockedHorns((traffic?.honkCandidates() ?? []).map(candidate => {
            const dx = candidate.x - listener.position.x;
            const dz = candidate.z - listener.position.z;
            const distance = Math.hypot(dx, dz);
            // Pan by bearing relative to the player's facing.
            const pan = distance > .01
              ? Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance))
              : 0;
            return { id: candidate.id, blocked: candidate.blocked, distance, pan };
          }), PHYSICS_STEP_SECONDS);
        }
        const response = police?.snapshot();
        if (response?.cruiser && !response.cruiser.returning && response.stars > 0) {
          const listener = getPlayerPose();
          const yaw = 2 * Math.atan2(listener.rotation.y, listener.rotation.w);
          const dx = response.cruiser.position.x - listener.position.x;
          const dz = response.cruiser.position.z - listener.position.z;
          const distance = Math.hypot(dx, dz);
          const pan = distance > .01
            ? Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance))
            : 0;
          audio.updateSiren({ distance, pan });
        } else if (emergency?.objective() && mounted?.site.id === AMBULANCE_ID) audio.updateSiren({ distance: 6, pan: 0 });
        else audio.updateSiren(null);
        ambienceRefresh -= PHYSICS_STEP_SECONDS;
        if (ambienceRefresh <= 0) {
          ambienceRefresh = .5;
          const position = getPlayerPose().position;
          const town = position.x >= TOWN.west && position.x <= TOWN.east && !worldSource.isWater(position);
          const nearbySurfaces = [
            [18,0],[-18,0],[0,18],[0,-18],[13,13],[13,-13],[-13,13],[-13,-13],
          ].map(([dx,dz]) => surfaceAt({x:position.x+dx!,z:position.z+dz!}));
          const coastal = !insideQuarryPit(position)
            && (surfaceAt(position) === 'sand'
              || nearbySurfaces.some(surface => surface === 'sand' || surface === 'water'));
          const phase = dayNight && sampleDayNight(dayNight.offset + (dayNight.running ? stepped * PHYSICS_STEP_SECONDS : 0)).phase;
          // F148 shared ambience levels; original town/coastal data
          // feeds the same calculation city zones feed.
          const ambience = ambienceLevels({
            phase: phase || undefined, townDensity: town ? 2 : 0, coastal,
            industrialDistance: Infinity, natureDensity: 0,
          });
          audio.setLoop('ambience:traffic', ambience.traffic ? 'traffic' : null, ambience.traffic);
          audio.setLoop('ambience:waves', ambience.waves ? 'waves' : null, ambience.waves);
          audio.setLoop('ambience:seagulls', ambience.seagulls ? 'seagulls' : null, ambience.seagulls);
          audio.setLoop('ambience:night', ambience.night ? 'night' : null, ambience.night);
          // F121: factory hum fades in over the last 55 m to the yard,
          // quieter on the night skeleton shift.
          const portsideDistance = Math.hypot(position.x - PORTSIDE.center.x,
            position.z - PORTSIDE.center.z);
          const coastGuardDistance = Math.hypot(position.x - COAST_GUARD.center.x,
            position.z - COAST_GUARD.center.z);
          audio.setIndustrialHum(Math.max(
            Math.max(0, 1 - portsideDistance / 55) * (phase === 'night' ? .45 : 1),
            // F124: station generator hum, quieter at night.
            Math.max(0, 1 - coastGuardDistance / 55) * (phase === 'night' ? .5 : .8)));
          // F122: rotor whoosh by nearest turbine, day and night.
          const turbineDistance = Math.min(...WIND_FARM.turbines.map(turbine =>
            Math.hypot(position.x - turbine.x, position.z - turbine.z)));
          audio.setWindFarmWhoosh(Math.max(0, 1 - turbineDistance / 70));
          // F123: crusher rumble by day, silent on the night shift.
          const quarryDistance = Math.hypot(position.x - QUARRY.crusher.x,
            position.z - QUARRY.crusher.z);
          audio.setQuarryRumble(Math.max(0, 1 - quarryDistance / 75)
            * (phase === 'night' ? 0 : 1));
          if (weatherEnabled) {
            const covered = atmosphereClock.weather.precipitation > .015 && scene.rainShelterAt(position);
            audio.setLoop('ambience:rain', atmosphereClock.weather.precipitation > .015 ? 'rain' : null,
              (covered ? .105 : .30) * atmosphereClock.weather.precipitation);
            audio.setShelteredRain(covered ? atmosphereClock.weather.precipitation : 0);
          }
        }
      }
      if (audioStart !== undefined) performanceTrace?.cpu('audio', audioStart);
      wallet?.step(PHYSICS_STEP_SECONDS);
      {
        const cycle = Math.floor(((dayNightClock?.offset ?? 0) + progress.daylight) / 480);
        if (cycle > marketCycle) {
          progress.worldDay += cycle - marketCycle;
          marketCycle = cycle;
          progress.markSave();
        }
      }
      updateMarketLease();
      if (progress.goldenPalms && canBoardOnFoot()
        && progress.goldenPalms.collect(getPlayerPose().position)) {
        progress.markSave();
        capturePlace();
        savePlaythrough(progress);
      }
      if (marketBuyQueued) { const itemId = marketBuyQueued; marketBuyQueued = null; runMarketBuy(itemId); }
      cameraHeading.step(seated() ? yawOf(getPlayerPose()) : null, PHYSICS_STEP_SECONDS,
        suspended() || benchmarkLike ? 0 : combineCameraOrbit(input.cameraOrbit(), touch?.cameraOrbit() ?? 0));
      const carBody = mounted ? driven.get(mounted.site.id)?.body : undefined;
      const carVelocity = calibratedCamera && carBody ? physics.getDrivingVelocity(carBody) : undefined;
      const close = menuEnabled && !suspended() && !debug.active() && !document.hidden &&
        (input.cameraCloseHeld() || touch?.zoomHeld() === true);
      cameraLens.step(carVelocity ? Math.hypot(carVelocity.vx, carVelocity.vz) : null, seated(), close, PHYSICS_STEP_SECONDS);
      playerTile = world.getTileAt(getPlayerPose().position);
      if (saveEnabled && (progress.dirty || stepped % 300 === 0)) {
        capturePlace();
        savePlaythrough(progress);
      }
      return true;
    });
    let timing = { steps: 0, alpha: 0, backlogSeconds: 0 };

    const benchmarkView = () => {
      const rect = host.getBoundingClientRect();
      return { width: Math.round(rect.width), height: Math.round(rect.height), dpr: window.devicePixelRatio || 1 };
    };
    let resolutionBenchmark: ReturnType<typeof createResolutionBenchmark> | null = null;
    if (resolutionMode && performanceTrace) {
      const canvas = host.querySelector('canvas')!;
      if (resolutionDrive && driveBenchmark) {
        driveBenchmark.attach(performanceTrace, scene.setBenchmarkRenderScale, canvas, scene.benchmarkSourceSize, scene.backend === 'webgpu');
        resolutionBenchmark = driveBenchmark;
      } else {
        resolutionBenchmark = createResolutionBenchmark(host, performanceTrace, scene.setBenchmarkRenderScale,
          benchmarkView, canvas, resolutionDrive ? () => { void restartDriveBenchmark(); } : undefined,
          upscalingDrive ? { supported: scene.backend === 'webgpu', sourceSize: scene.benchmarkSourceSize } : undefined, groundComparison);
        if (resolutionDrive) driveBenchmark = resolutionBenchmark;
      }
    }
    const benchmarkTerrainReady = () => {
      const tiles = streaming.getSnapshot();
      return tiles.active > 0 && tiles.pendingLoads === 0 && tiles.requested === 0 && tiles.loading === 0;
    };
    const rainComparison = rainComparisonMode && performanceTrace
      ? createRainComparison(host, performanceTrace, host.querySelector('canvas')!, benchmarkTerrainReady,
        style=>scene.setRainStyle(style==='revised'), ()=>{
          const state=scene.getSnapshot();
          return { camera:state.camera, precipitation:atmosphereClock.weather.precipitation, streaks:state.rainStreaks,
            puddles:state.rainPuddles, reflections:state.rainReflections ?? 'off', sheltered:scene.rainShelterAt(getPlayerPose().position) };
        })
      : undefined;
    const oceanComparison = oceanComparisonMode && performanceTrace
      ? createOceanComparison(host, performanceTrace, host.querySelector('canvas')!, benchmarkTerrainReady,
        style => scene.setOceanStyle(style === 'revised'), () => {
          const state = scene.getSnapshot();
          return { camera: state.camera, water: state.water, shadows: state.shadows.enabled };
        })
      : undefined;
    const actorStress = performanceTrace && (npcStressMode || vehicleCamera)
      ? npcStressMode ? createNpcStressBenchmark(host, performanceTrace, host.querySelector('canvas')!, benchmarkView,
        scene.addResident, scene.residentArt, benchmarkTerrainReady, npcCameraDistance, npcStressDetail)
        : createVehicleStressBenchmark(host, performanceTrace, host.querySelector('canvas')!, benchmarkView,
          scene, benchmarkTerrainReady, vehicleCamera!)
      : undefined;
    if (routeBenchmark && performanceTrace) {
      const downtown = downtownPreview['downtown-crossing']!;
      realLoadBenchmark = createRealLoadBenchmark(host, performanceTrace, [
        { id: 'downtown', label: 'Downtown', start: downtown },
        { id: 'market', label: 'Weekly market', start: MARKET.preview },
        { id: 'portside', label: 'Portside Works', start: PORTSIDE.preview },
        { id: 'downtown-control', label: 'Downtown control', start: downtown },
      ], segment => {
        const walker = makePlayer({ ...segment.start, y: ISLAND_SPAWN.y });
        player.dispose();
        player = walker;
        playerYaw = 0;
        input.reset();
      }, benchmarkView, benchmarkTerrainReady);
    }
    const smokeMode = query.get('smoke');
    if (query.get('inspect') === '1' || smokeMode === 'auto' || smokeMode === 'webgl2') {
      realLoadBenchmark?.cancel('Disable inspection and backend smoke to benchmark.');
    }
    const selectAmbient = createAmbientSelector(ambientSites);
    if (!benchmarkLike && !routeBenchmark && !overview) {
      audio = createAudioSession();
      audio.setMuted(audioSettings.muted);
      audio.setVolume(audioSettings.volume);
      audio.setChannelVolumes(audioSettings.channels);
      if (inspection) audioControls = createAudioControls(host, audio, () => {
        if (audio) setAudioSettings({ muted: audio.isMuted(), volume: audio.getVolume(), channels: audio.getChannelVolumes() });
      });
    }
    let nextAmbientUpdate = -Infinity;
    let ambientPosition = getPlayerPose().position;
    let ambientSpeed = 0;
    function applyQuality(tier: QualityTier): void {
      scene.setQualityTier(tier);
      nextAmbientUpdate = -Infinity;
      if (!QUALITY_SETTINGS[tier].optionalDetails) {
        scene.setAmbientDetails(selectAmbient(ambientPosition, scene.getGroundViewBounds(), 0, false));
      }
    }
    applyQuality(qualityTier);
    const nearbyRat = wildlife?.prepareNearby(getPlayerPose().position);
    if (nearbyRat && startupSplash?.visible()) {
      // An optional model may finish after startup on a slow connection.
      startupSplash.show('Preparing nearby wildlife…');
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([nearbyRat, new Promise<void>(resolve => { timeout = setTimeout(resolve, 1500); })]);
      } finally { clearTimeout(timeout); }
    }
    if (!legacyMaterialPreparation && !benchmarkLike && !overview && !inspection && startupSplash?.visible()) {
      startupSplash.show('Preparing materials…');
      await scene.prepareInitialMaterials();
    }
    const boatSnapshot = (craft?: Boat | null) => craft ? {
      ...craft.vehicle.snapshot(), pose:boatPose(craft),
      ...physics.getDrivingVelocity(craft.body), dockable:docked(craft),
    } : null;
    const publish = (): void => {
      if (physics.getSnapshot().disposed) return;
      if (query.get('inspect') === '1') view.showSceneDiagnostics(JSON.stringify({ ...scene.getSnapshot(), physics: physics.getSnapshot(),
        parked: [...parked.values()].map(vehicle => vehicle.snapshot()).sort((a,b) => a.id.localeCompare(b.id)),
        streaming: { ...streaming.getSnapshot(), waitingForCollision, preparation: mapPreparation.snapshot() },
        world: { ...world.getSnapshot(), playerTile: world.getSnapshot().disposed ? null : playerTile },
        interactiveProps: physics.getSnapshot().disposed ? [] : interactiveProps.map(prop=>({id:prop.id,active:physics.isPropActive(prop.body),pose:physics.getPose(prop.body),art:prop.visual.state()})),
        audio: audio?.snapshot() ?? null,
        traffic: traffic?.snapshot() ?? null,
        wildlife: wildlife ? {...wildlife.snapshot(),art:scene.wildlifeArt()} : null,
        residents: residents ? {...residents.snapshot(),art:scene.residentArt()} : null,
        ...(breakdown ? { breakdown: breakdown.snapshot() } : {}),
        ...(cafeShelterEnabled ? { cafeShelter: cafeState ?? null } : {}),
        ...(neighborhood ? { neighborhood: { ...neighborhood.snapshot(), oranges: orangeSpill?.sample(), fishing } } : {}),
        ...(retailCast ? { retail: { id: activeShops[0]?.id, actors: retailCast.snapshot(), rigs: scene.residentArt().rigs } } : {}),
        ...(routinePhase ? { routines: { phase: routinePhase, schedule: routineFor(routinePhase),
          parkingSites: overnightSites.map(site=>site.id),
          overnight: [...overnight.values()].map(({site})=>({id:site.id,position:site.pose.position})),
          retailBreaks: activeShops.filter(shop=>progress.retail.onBreak(shop.id)).map(shop=>shop.id) } } : {}),
        ...(fixedAmbient ? { fixedAmbient: { ...fixedAmbient.snapshot(), rigs: scene.residentArt().rigs } } : {}),
        parkedHullCount: parkedHulls.size, shorelineBarrierCount, treeColliderCount,
        adopted: [...adopted].map(([id])=>({id,body:driven.get(id)!.body.id})),
        health: health?.snapshot()??null,
        wallet: wallet?.snapshot() ?? null,
        weather: { ...atmosphereClock.weather, ...atmosphereClock.atmosphere,
          outdoorSeconds: atmosphereClock.seconds,
          thunderPlayed: audio?.snapshot().thunder ?? 0 },
        ...(fuelView ? (() => {
          const current = mounted && driven.get(mounted.site.id);
          return { fuel: current ? { fraction:current.controller.fuel,status:fuelStatus(current.controller.fuel),atStation:!!fuelCar() } : null };
        })() : {}),
        garage: garage ? { ...garage.snapshot(), paints: Object.fromEntries(paints) } : null,
        ...(dealerEnabled ? { dealer: { present: dealerLeaseCount > 0, display: dealerLeaseCount ? DEALER_DISPLAYS.map(d=>d.placement.id) : [] } } : {}),
        ...(flightEnabled ? { airport: { present: airportLeaseCount > 0, parkedPlane: airportLeaseCount ? 'airport:parked-plane' : null } } : {}),
        deliveries: deliveries?.snapshot() ?? null,
        emergency: emergency?.snapshot() ?? null,
        goldenPalms: progress.goldenPalms?.snapshot() ?? null,
        market: marketSnapshot(),
        vehicleJobs: vehicleJobs?.snapshot() ?? null,
        wanted: police?.snapshot()??null,
        combat: combat ? {...combat.snapshot(), aiming:combatInput?.aim()??false, wheelOpen:combatInput?.wheelOpen()??false} : null,
        touch: touch ? { cameraOrbit:touch.cameraOrbit(), suspended:suspended(), aim:touch.aimActive(), fire:touch.fireHeld(), locked:touchAimLocked } : null,
        interaction: { mounted: flight.id() ?? boat?.site.id ?? mounted?.site.id ?? null, noSafeExit, taxiPassenger: Boolean(taxiPose()), teleport: cloudTransition?.phase() ?? 'idle', lastTeleport,
          bench: { nearby: nearbyBench(getPlayerPose().position)?.seat.id ?? null,
            seated: benchSitting.seatId(), phase: benchSitting.phase(), exitBlocked: benchExitBlocked } },
        aircraft: flight.snapshot(),
        boating: boatSnapshot(boat ?? boats.get(BOAT_ID)),
        coastGuardStation: { boat: boatSnapshot(boats.get(PATROL_BOAT_ID)),
          inside: !physics.getSnapshot().disposed && insideCoastGuardGrounds(getPlayerPose().position) },
        ...(playerFishing ? { playerFishing:{stage:playerFishing.state()?.stage??null,caught:progress.fishCaught} } : {}),
        ...(marinaEnabled ? { marina:{ charter:progress.marinaCharter, boat:boatSnapshot(boats.get(CHARTER_BOAT_ID)),
          jetSkiRented:progress.jetSkiRented, jetSki:boatSnapshot(boats.get(JET_SKI_ID)) } } : {}),
        ...(motelEnabled ? { motel:{ owned:progress.motelOwned } } : {}),
        ...(hospitalEnabled ? { hospital:{ entrance:HOSPITAL.entrance, respawn:HOSPITAL.respawn } } : {}),
        palmRidge: { center: PALM_RIDGE.center, summitY: PALM_RIDGE.summitY,
          onHill: insidePalmRidge(getPlayerPose().position),
          groundY: elevatedGroundAt(getPlayerPose().position) ?? 0 },
        reservoir: { center: RESERVOIR.center, waterY: RESERVOIR.waterY,
          damY: RESERVOIR.damY, onDam: onReservoirDam(getPlayerPose().position),
          inWater: insideReservoirWater(getPlayerPose().position),
          groundY: elevatedGroundAt(getPlayerPose().position) ?? 0,
          boatPresent: boats.has(RESERVOIR_BOAT_ID) },
        courthouse: { courtEntrance: COURTHOUSE.courtEntrance, hqEntrance: COURTHOUSE.hqEntrance,
          respawn: COURTHOUSE.respawn, inYard: insideCruiserYard(getPlayerPose().position),
          cruiserPresent: driven.has(CRUISER_ID) },
        driving: [...driven.values()].map(car => ({ id: car.site.id, pose: drivenPose(car),
          ...physics.getDrivingVelocity(car.body), surface: drivingSurface(drivenPose(car).position),
          kind: car.site.definition.id === 'sport-bike' ? 'motorcycle' : 'car',
          lean: car.site.definition.id === 'sport-bike' ? motorcycleLean(physics.getDrivingVelocity(car.body), yawOf(drivenPose(car))) : 0 })),
        player: { locomotion: seated() ? 'seated' : player.getSnapshot().locomotion, disposed: !seated() && player.getSnapshot().disposed,
          knockdown: playerKnockdown.snapshot(),
          groundSurface: !seated() && player.getSnapshot().disposed ? null
            : worldSource.surfaceAt(getPlayerPose().position,
              getPlayerPose().position.y - PLAYER_HALF_EXTENTS.y).kind,
          pose: !seated() && player.getSnapshot().disposed ? null : getPlayerPose(),
          renderedPose: !seated() && player.getSnapshot().disposed ? null : getPlayerPose(timing.alpha) },
        groundDirections: scene.getGroundDirections(), timing, input: input.getSnapshot() }));
    };
    const damagedVehicles: VehicleDamageVisual[] = [];
    const trackVehicles: TrackVehicle[] = [], trackWalkers: TrackWalker[] = [];
    const renderFrame = (time: number, finalBounds: Bounds) => {
      const syncStart = performanceTrace?.hasFrame() ? performance.now() : undefined;
      const pose = getPlayerPose(timing.alpha);
      const activeCar = mounted ? driven.get(mounted.site.id) : undefined;
      const velocity = activeCar ? physics.getDrivingVelocity(activeCar.body) : undefined;
      const moving = velocity && (Math.hypot(velocity.vx, velocity.vz) > .85 || Math.abs(velocity.yawRate) > .35);
      const taxiDestination = traffic?.taxiDestinationStatus();
      const taxiAction = canBoardOnFoot() ? traffic?.taxiAction(pose.position) : null;
      const takeover = canBoardOnFoot() ? traffic?.takeoverCandidates(pose.position)[0] : null;
      const takeoverTaxi = !takeover && taxiAction && canBoardOnFoot() ? traffic?.takeoverCandidates(pose.position,true)[0] : null;
      if (takeoverDenied !== takeover?.id && takeoverDenied !== takeoverTaxi?.id) takeoverDenied=null;
      const delivery = nearbyDelivery(pose.position);
      const offer = nearbyVehicleOffer(pose.position);
      const readyHandover=readyVehicleHandover();
      const room = nearbyInterior(pose.position);
      fuelView?.update(activeCar?.controller.fuel);
      const fuelReady = !!fuelCar();
      const atDealer = dealerView && dealerNearby(pose.position);
      const marinaReady = marinaView && atMarina(pose.position);
      const motelReady = motelView && atMotelReception(pose.position);
      const hospitalReady = hospitalView && atHospitalEntrance(pose.position);
      const marketVendor = marketView ? nearbyMarketVendor(pose.position) : null;
      const marketSignReady = marketView && !scheduleNow().open && atMarketSign(pose.position);
      const boardingBoat = nearbyBoat();
      const workshopReady = workshopView && !garageBlocked() && (police?.snapshot().stars ?? 0) === 0
        ? activeGarageBay() : null;
      const roadNearby = canBoardOnFoot() && !overview && !benchmarkLike && nearbyVehicle();
      const benchNearby = !overview && !benchmarkLike ? nearbyBench(pose.position) : null;
      const orangeAction = canBoardOnFoot() ? orangeSpill?.action(pose.position) : undefined;
      const orangeThanks = canBoardOnFoot() && orangeSpill?.thanks(pose.position);
      const cast = playerFishing?.state();
      const canCast = playerFishing && canBoardOnFoot() && fishingSpotAt(pose.position);
      const fishingHint = cast ? (cast.stage==='bite' ? 'E · Reel in!' : cast.stage==='caught'
        ? `Fish caught! · Total: ${progress.fishCaught}` : fishingPrompts[cast.stage]) : canCast ? 'E · Cast line' : '';
      const message = fishingHint || (orangeAction ? 'E · ' + orangeMessage[orangeAction] : orangeThanks ? orangeMessage.thanks
        : readyHandover ? noSafeExit ? 'Move to a clear spot in the drop-off area' : 'E · Deliver vehicle'
        : marinaReady ? 'E · Harbor Charters'
        : motelReady ? progress.motelOwned ? 'E · Palms Motel office' : 'E · Palms Motel'
        : hospitalReady ? 'E · Town Hospital'
        : marketVendor ? 'E · ' + marketVendor.name
        : marketSignReady ? 'E · Weekly market sign'
        : atDealer ? 'E · Browse cars'
        : offer ? 'E · Accept vehicle job'
        : delivery ? delivery.kind === 'pickup' ? 'E · Pick up delivery' : 'E · Hand over delivery'
        : fuelReady ? 'E · Refuel · Shift+E · Exit car'
        : workshopReady ?
          mounted ? workshopReady === 'motel' ? 'E · Motel garage · Shift+E · Exit car'
            : 'E · Workshop · Shift+E · Exit car' : 'E · Open garage'
        : room ? suiteLocked(room) ? 'Palms Motel suite · Buy the motel at reception'
          : doorBlocked() ? (police?.snapshot().stars ?? 0) > 0
          ? 'Lose your wanted level before entering' : 'Finish or cancel the active job before entering'
          : 'E · Enter ' + room.name
        : taxiPose() ? taxiExitBlocked ? 'No safe place to exit · E to try again'
        : traffic?.taxiExitPending() ? 'Taxi · Finding a safe stop'
        : taxiDestination === 'arrived' ? 'Taxi · Arrived · E to exit'
        : taxiDestination === 'en-route' ? 'Taxi · En route · E to stop early' : 'Taxi passenger · E to request a stop'
        : flight.hint(pose.position, canBoardOnFoot(), noSafeExit) ?? (aboard ? noSafeExit ? 'Slow down · Find clear water or return alongside the dock'
        : boat?.site.kind === 'jet-ski' ? 'WASD · Jet ski · S brake/reverse · E dock/swim'
        : 'WASD · Boat · S reverse thrust · E dock/swim'
        : boardingBoat ? boardingBoat.site.id === JET_SKI_ID ? 'E · Board jet ski'
          : boardingBoat.site.id === PATROL_BOAT_ID ? 'E · Board patrol boat'
          : boardingBoat.site.id === CHARTER_BOAT_ID ? 'E · Board charter boat'
          : boardingBoat.site.id === RESERVOIR_BOAT_ID ? 'E · Board reservoir boat' : 'E · Board boat'
        : benchSitting.active() ? benchExitBlocked ? 'No safe place to stand · E to try again'
          : 'E · Stand up · WASD · Stand up'
        : mounted?.vehicle.getDamage().disabled ? moving ? 'Engine disabled · Brake · Slow down to exit'
        : noSafeExit ? 'Engine disabled · No safe place to exit' : 'Engine disabled · E · Exit vehicle'
        : mounted ? moving ? 'WASD · Drive · Slow down to exit'
        : noSafeExit ? 'No safe place to exit' : 'WASD · Drive · E · Exit vehicle'
        : taxiAction === 'board' ? 'E · Ride as taxi passenger' + (takeoverTaxi ? ' · Shift+E · Take over' : '')
        : benchNearby ? 'E · Sit on bench'
        : roadNearby && roadNearby.id === AMBULANCE_ID ? 'E · Drive ambulance · start emergency shift'
        : roadNearby ? 'E · Enter vehicle'
        : takeover ? takeoverDenied ? 'No safe room for driver exit' : 'E · Take over vehicle'
        : taxiAction === 'waiting' ? 'Taxi is stopping · Approach to board'
        : taxiAction === 'hail' ? 'E · Hail taxi' + (takeoverTaxi ? ' · Shift+E · Take over' : '')
        : !mounted && !aboard && player.getSnapshot().locomotion === 'swimming' ? 'WASD · Swim · Approach the beach to walk ashore' : ''));
      let hint = message;
      if (touch) {
        const flying = flight.active();
        const advanced = seated() && !mounted && !aboard && !benchSitting.active() && !flying;
        let label = 'Interact';
        if (cast?.stage==='bite') label='Reel in';
        else if (cast?.stage==='waiting' || cast?.stage==='cast') label='Reel early';
        else if (canCast && !cast) label='Cast line';
        else if (orangeAction) label = orangeMessage[orangeAction];
        else if (readyHandover) label = 'Deliver vehicle';
        else if (marinaReady) label = 'Harbor Charters';
        else if (motelReady) label = 'Palms Motel';
        else if (hospitalReady) label = 'Town Hospital';
        else if (marketVendor) label = marketVendor.name;
        else if (marketSignReady) label = 'Weekly market';
        else if (atDealer) label = 'Browse cars';
        else if (offer) label = 'Accept job';
        else if (delivery) label = delivery.kind === 'pickup' ? 'Pick up delivery' : 'Hand over delivery';
        else if (fuelReady) label = 'Refuel';
        else if (workshopReady) label = mounted ? workshopReady === 'motel' ? 'Motel garage' : 'Workshop' : 'Open garage';
        else if (room && suiteLocked(room)) label = 'Locked suite';
        else if (room && !doorBlocked()) label = 'Enter ' + room.name;
        else if (taxiPose()) label = taxiDestination === 'arrived' ? 'Exit taxi' : 'Stop taxi';
        else if (benchSitting.active()) label = 'Stand up';
        else if (taxiAction === 'board') label = 'Board taxi';
        else if (benchNearby && !boardingBoat) label = 'Sit on bench';
        else if (!roadNearby && !takeover && taxiAction === 'hail') label = 'Hail taxi';
        else if (aboard) label = boat?.site.kind === 'jet-ski' ? 'Exit jet ski' : 'Exit boat';
        else if (boardingBoat) label = boardingBoat.site.id === JET_SKI_ID ? 'Board jet ski'
          : boardingBoat.site.id === PATROL_BOAT_ID ? 'Board patrol boat'
          : boardingBoat.site.id === CHARTER_BOAT_ID ? 'Board charter boat'
          : boardingBoat.site.id === RESERVOIR_BOAT_ID ? 'Board reservoir boat' : 'Board boat';
        else if (mounted || advanced || flying) label = 'Exit vehicle';
        else if (message.includes('Enter helicopter')) label = 'Enter helicopter';
        else if (message.includes('Enter plane')) label = 'Enter plane';
        else if (roadNearby) label = 'Enter vehicle';
        else if (takeover) label = 'Take over vehicle';
        touch.update(flying ? 'flight' : advanced ? 'other' : mounted || aboard ? 'drive' : 'walk', label, (fuelReady || !!workshopReady) && !!mounted);
        const combatUsable=!!combatInput && canUseCombat();
        touch.showLoadout(combatUsable);
        const combatSnap=combat?.snapshot();
        touch.setCombat({ fire:combatUsable && combat?.slot()!=='hands',
          aim:combatUsable && combat?.slot()==='pistol',
          reload:combatUsable && combat?.slot()==='pistol',
          reloadReady:!!combatSnap && combatSnap.ammo<combatSnap.magazineSize && !combatSnap.reloading });
        combatInput?.setTouchReticle(combatUsable && combat?.slot()!=='hands',
          touch.aimActive(), touchAimLocked);
        if (cast) hint=cast.stage==='bite' ? 'Bite! Tap Reel in' : fishingHint;
        else if (orangeThanks) hint = orangeMessage.thanks;
        else if (taxiPose()) hint = taxiExitBlocked ? 'No safe place to exit. Try again.'
          : taxiDestination === 'arrived' ? 'Taxi arrived' : traffic?.taxiExitPending() ? 'Finding a safe stop' : '';
        else if (benchExitBlocked && benchSitting.active()) hint = 'No safe place to stand. Try again.';
        else if (flying) hint = 'Hold Lift to climb or descend · Forward/Back + stick to fly · land to exit';
        else if (advanced) hint = 'This mode needs a keyboard for now';
        else if (mounted && moving) hint = 'Slow down to exit';
        else if (noSafeExit && mounted) hint = 'Move to a clear spot to exit';
        else if (room && (doorBlocked() || suiteLocked(room))) hint = message;
        else if (label === 'Interact' && message.includes('WASD · Swim')) hint = 'Swim toward the beach to walk ashore';
        else hint = '';
      }
      if (resolutionDrive) hint = '';
      if (vehicleHint.textContent !== hint) {
        vehicleHint.textContent = hint;
        vehicleHint.hidden = !hint;
      }
      if (ambientSites.length && QUALITY_SETTINGS[qualityTier].optionalDetails) {
        const position = getPlayerPose().position;
        if (timing.steps) {
          ambientSpeed = Math.hypot(position.x - ambientPosition.x, position.z - ambientPosition.z)
            / (timing.steps * PHYSICS_STEP_SECONDS);
        }
        ambientPosition = position;
        if (time >= nextAmbientUpdate) {
          scene.setAmbientDetails(selectAmbient(position, finalBounds, ambientSpeed, true));
          nextAmbientUpdate = time + 125;
        }
      }
      for (const car of driven.values()) {
        const carPose = drivenPose(car, timing.alpha);
        const { x,y,z } = carPose.position;
        // F093: the driven car's body heaves, pitches and rolls with its
        // wheels (curb mounting, braking dive, cornering lean); parked
        // cars stay flat. The bike keeps its cosmetic banking on top.
        const wheels = mounted?.site.id === car.site.id ? car.controller.wheels : null;
        const lean = (car.site.definition.id === 'sport-bike'
          ? motorcycleLean(physics.getDrivingVelocity(car.body), yawOf(carPose)) : 0)
          + (wheels?.roll ?? 0);
        scene.moveVehicle(car.site.id, [x, y + (wheels?.heave ?? 0), z], yawOf(carPose),
          undefined, lean, wheels?.pitch ?? 0);
        const isMounted = mounted?.site.id === car.site.id;
        scene.setVehicleNightState(car.site.id, {
          on: isMounted, player: isMounted, braking: isMounted && engineInput.brake > 0,
        });
      }
      if (boat) {
        const pose = boatPose(boat,timing.alpha);
        scene.moveVehicle(boat.site.id, [pose.position.x, pose.position.y, pose.position.z], yawOf(pose));
      }
      scene.setJetSpray(aboard && boat?.site.kind === 'jet-ski' ? (() => {
        const pose = boatPose(boat, timing.alpha), yaw = yawOf(pose);
        const velocity = physics.getDrivingVelocity(boat.body);
        return { x: pose.position.x, z: pose.position.z, yaw,
          speed: velocity.vx * Math.sin(yaw) + velocity.vz * Math.cos(yaw) };
      })() : null, Math.max(timing.steps, 1) * PHYSICS_STEP_SECONDS);
      { // Ground tracks: one feed, ring buffer + shader fade in rendering.
        const dt = Math.max(timing.steps, 1) * PHYSICS_STEP_SECONDS;
        const playerPose = getPlayerPose(timing.alpha);
        // The track layer consumes these arrays synchronously and retains only
        // its own scalar per-ID state, never the input records or wheel list.
        trackVehicles.length = 0;
        trackWalkers.length = 0;
        traffic?.appendTrackSources(trackVehicles);
        residents?.appendTrackSources(trackWalkers);
        const car = mounted ? driven.get(mounted.site.id) : undefined;
        if (car) {
          const carPose = drivenPose(car, timing.alpha);
          const yaw = yawOf(carPose);
          const velocity = physics.getDrivingVelocity(car.body);
          trackVehicles.push({ id: `player:${car.site.id}`,
            x: carPose.position.x, z: carPose.position.z, y: carPose.position.y, yaw,
            speed: velocity.vx * Math.sin(yaw) + velocity.vz * Math.cos(yaw),
            halfWidth: car.halfExtents.x, halfLength: car.halfExtents.z,
            slipAngle: car.controller.wheels?.slip ?? 0, brake: engineInput.brake,
            ...(car.controller.wheels ? { wheels: car.controller.wheels.wheels } : {}) });
        }
        const cruiser = police?.snapshot().cruiser;
        if (cruiser && !cruiser.returning) {
          const yaw = policeTrackPrev?.yaw ?? 0;
          const speed = policeTrackPrev && dt > 0
            ? ((cruiser.position.x - policeTrackPrev.x) * Math.sin(yaw)
              + (cruiser.position.z - policeTrackPrev.z) * Math.cos(yaw)) / dt : 0;
          trackVehicles.push({ id: 'police:cruiser', x: cruiser.position.x,
            z: cruiser.position.z, yaw, speed, halfWidth: .95, halfLength: 2.4 });
          policeTrackPrev = { x: cruiser.position.x, z: cruiser.position.z,
            yaw: Math.abs(speed) > .5
              ? Math.atan2(cruiser.position.x - (policeTrackPrev?.x ?? cruiser.position.x),
                  cruiser.position.z - (policeTrackPrev?.z ?? cruiser.position.z)) : yaw };
        } else policeTrackPrev = null;
        scene.updateTracks({
          focus: playerPose.position,
          player: seated() || aboard || flight.active() ? null : {
            id: 'player', x: playerPose.position.x, z: playerPose.position.z,
            y: playerPose.position.y - PLAYER_HALF_EXTENTS.y,
            yaw: playerYaw, motion: playerMotion },
          npcs: trackWalkers,
          vehicles: trackVehicles,
        }, dt);
      }
      flight.render(timing.alpha);
      traffic?.render(timing.alpha);
      if (signalsEnabled && traffic) scene.setTrafficSignals(traffic.signalVisuals(pose.position,finalBounds)
        .filter(head => streaming.isReady(tilesIn(around(head,.4)))));
      if(police){
        scene.setPoliceVisuals(police.render(timing.alpha));
        const state=police.snapshot();
        wantedView?.update(state,state.cruiser!==null);
        minimap?.setSearchPoint(state.searching?state.lastSeen??state.incident:null);
      }
      if (scene.vehicleHitboxesEnabled()) {
        const outlines: VehicleHitbox[] = [];
        for (const [id, mesh] of parkedHullShapes) {
          if (parkedHulls.has(id)) outlines.push({ id, mesh });
        }
        for (const car of driven.values()) outlines.push({ id: car.site.id,
          halfExtents: car.halfExtents, pose: physics.getPose(car.body, timing.alpha) });
        for (const craft of boats.values()) outlines.push({ id:craft.site.id,
          halfExtents:craft.site.half, pose:physics.getPose(craft.body,timing.alpha) });
        scene.setVehicleHitboxes(outlines.concat(flight.hitboxes(timing.alpha), traffic?.hitboxes(timing.alpha) ?? [], police?.hitboxes(timing.alpha)??[]));
      }
      const actorStart = (residents || wildlife || actorStress) && performanceTrace?.hasFrame() ? performance.now() : undefined;
      residents?.render(timing.alpha);
      wildlife?.render(timing.alpha);
      actorStress?.render(time);
      if (actorStart !== undefined) performanceTrace?.cpu('actor-animation', actorStart);
      for(const prop of interactiveProps) {
        const pose = physics.getPose(prop.body,timing.alpha);
        prop.visual.update(pose);
        if (prop.definition.id === 'street-light') {
          scene.updateStreetLight(prop.id,
            [pose.position.x, pose.position.y, pose.position.z],
            propLampOn(pose.rotation));
        }
      }
      damagedVehicles.length = 0;
      for (const site of residentParking.values()) {
        const damage = parked.get(site.id)!.getDamage();
        if (!hasVisibleVehicleDamage(damage)) continue;
        const car = driven.get(site.id);
        const p = site.pose.position;
        const carPose = car ? drivenPose(car, timing.alpha) : null;
        const [width, height, length] = site.definition.size;
        damagedVehicles.push({ id: site.id, position: carPose?.position ?? { x: p[0], y: p[1], z: p[2] },
          yaw: carPose ? yawOf(carPose) : site.pose.yaw,
          size: [width * site.scale, height * site.scale, length * site.scale], damage });
      }
      scene.setVehicleDamage(damagedVehicles, Math.max(0, physics.getStepCount() - 1 + timing.alpha) * PHYSICS_STEP_SECONDS);
      const seconds = animationTime(timing.alpha);
      const handoff = transfer.active(seconds) ? transfer.sample(seconds, transferPoint(pose)) : null;
      combatInput?.sync();
      if (combat && combatView) {
        const snap = combat.snapshot();
        combatView.setAmmo(snap.slot === 'pistol'
          ? (snap.reloading ? 'Reloading…' : `${snap.ammo} / ${snap.magazineSize}`) : null);
      }
      const direction=benchSitting.pose(timing.alpha)?.yaw ?? resolveAim(pose.position) ?? playerYaw;
      const riding = mounted?.site.definition.id === 'sport-bike' || (aboard && boat?.site.kind === 'jet-ski');
      if (weatherEnabled) {
        const rainStart = performanceTrace?.hasFrame() ? performance.now() : undefined;
        const rainSeconds = rainComparison?.seconds() ?? atmosphereClock.seconds;
        scene.updateWeather(atmosphereClock.weather, atmosphereClock.atmosphere,
          pose.position, rainSeconds, atmosphereClock.surfaceWater(rainSeconds));
        if (rainStart !== undefined) performanceTrace?.cpu('rain-effects',rainStart);
      }
      if (retailCast) {
        const distance = (shop: RetailSite) => Math.hypot(shop.anchor.x - pose.position.x, shop.anchor.z - pose.position.z);
        // A pair of adjacent vendors should both look open. Keep the budget
        // small and retain a shop briefly at the edge to avoid actor churn.
        activeShops = ISLAND_RETAIL.map(shop => ({ shop, metres: distance(shop), retained: activeShops.includes(shop) }))
          .filter(({ metres, retained }) => metres <= (retained ? 31 : 26))
          .sort((a, b) => a.metres - b.metres).slice(0, 2).map(({ shop }) => shop);
        const actors = activeShops.flatMap(shop => sampleRetail(shop, progress.retail.seconds(shop.id), 'exterior', progress.retail.onBreak(shop.id)));
        retailCast.update(actors.filter(a => streaming.isReady([world.getTileAt(a.pose)])));
      }
      if (fixedAmbient) fixedAmbient.update(pose.position, finalBounds, seconds, ambientPhase, atmosphereClock.weather.precipitation);
      scene.setPortsideSmoke(seconds, pose.position, ambientPhase);
      const lineFishing=playerFishing?.state();
      if(lineFishing) {
        playerFishingArt??=scene.addLineFishing();
        playerFishingArt.update(lineFishing);
      } else if(playerFishingArt) { playerFishingArt.dispose();playerFishingArt=undefined; }
      {
        const call = emergency?.objective();
        const showPatient = call?.kind === 'emergency-pickup' &&
          Math.hypot(pose.position.x - call.stop.x, pose.position.z - call.stop.z) < 70 &&
          flightReady(call.stop.x, call.stop.z, .5);
        if (showPatient && patientCallId !== call.call.id) {
          patientArt?.dispose();
          patientArt = scene.addResident('emergency:patient');
          patientCallId = call.call.id;
        } else if (!showPatient && patientArt) {
          patientArt.dispose(); patientArt = null; patientCallId = null;
        }
        if (showPatient && patientArt) {
          patientArt.move({ x: call.stop.x, z: call.stop.z, yaw: 0, motion: 'idle',
            seconds, reaction: { stage: 'fall', progress: 1 } });
        }
        const ambulanceCar = driven.get(AMBULANCE_ID);
        const lightsOn = Boolean(call && mounted?.site.id === AMBULANCE_ID && ambulanceCar);
        if (lightsOn && ambulanceCar) {
          const carPose = drivenPose(ambulanceCar, timing.alpha);
          scene.setEmergencyLights({ position: { ...carPose.position,
            y: carPose.position.y + AMBULANCE.size[1] * AMBULANCE_HOME.scale + .06 },
            yaw: yawOf(carPose) }, seconds);
        } else scene.setEmergencyLights(null, seconds);
      }
      const knockdown = playerKnockdown.snapshot();
      if (syncStart !== undefined) performanceTrace?.cpu('render-sync', syncStart);
      scene.renderFrame(oceanComparison ? undefined : pose,
        (!seated() || benchSitting.active()) && !vehicleStressMode, {
        ...(lineFishing ? { fishingLift:lineFishing.stage==='caught'?Math.min(1,lineFishing.age*2.7):0 } : {}),
        ...(knockdown.reaction ? { reaction: knockdown.reaction } : {}),
        ...(benchSitting.active() ? { benchPose: benchSitting.pose(timing.alpha)?.amount ?? 0 } : {}),
        motion: knockdown.active || benchSitting.active() ? 'idle' : playerMotion, yaw: knockdown.active ? knockdown.yaw : lineFishing ? Math.atan2(lineFishing.spot.water.x-lineFishing.origin.x,
          lineFishing.spot.water.z-lineFishing.origin.z) : direction, swimming: !seated() && player.getSnapshot().locomotion === 'swimming',
        seconds: oceanComparison?.seconds() ?? seconds, ...(riding ? { riding: { lean: motorcycleLean(physics.getDrivingVelocity(mounted ? driven.get(mounted.site.id)!.body : boat!.body), yawOf(pose)) }, yaw: yawOf(pose), motion: 'idle' as const } : {}),
        ...(handoff ? { transfer: handoff } : {}),
        ...(combat ? { weaponVisuals:combat.visuals(),...(canUseCombat() ? {weapon:combat.slot()} : {}) } : {}),
      });
      const hudWorkStart = performanceTrace?.hasFrame() ? performance.now() : undefined;
      minimap?.update(pose.position, cameraHeading.getYaw(timing.alpha), seated());
      if (wallet && walletView) walletView.update(wallet.snapshot());
      if (deliveries) {
        const objective=deliveries.objective();
        const job=vehicleJobs?.active();
        const offer=vehicleOffer(pose.position);
        const car=job ? driven.get(job.job.siteId) : undefined;
        const assigned=car && job?.vehicle===car.body.id;
        const boarded=assigned && mounted?.site.id===car.site.id;
        const objectiveStop=job ? boarded ? job.job.dropoff : assigned ?
          { ...drivenPose(car).position,name:'Assigned vehicle' } : job.job.offer : offer?.offer;
        const choosingVehicle = !!objectiveStop && (!objective ||
          Math.hypot(pose.position.x-objectiveStop.x,pose.position.z-objectiveStop.z) <
          Math.hypot(pose.position.x-objective.stop.x,pose.position.z-objective.stop.z));
        const showCar=job || choosingVehicle;
        const notice=vehicleJobs?.notice();
        const call=emergency?.objective();
        const clock=(value:number)=>{const total=Math.ceil(value);return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;};
        const inAmbulance=mounted?.site.id===AMBULANCE_ID;
        if (call) deliveryView?.update({kind:call.kind,title:'Emergency callout',cancelLabel:'End shift',
          message:!inAmbulance ? `Return to the ambulance · ${call.call.patient} waiting at ${call.call.pickup.name}`
            : call.kind==='emergency-pickup'
              ? `${call.call.patient} at ${call.stop.name} · stop beside them · $${call.reward} + $${call.bonus} bonus · ${clock(call.bonusLeft)} bonus time · chain ${call.chain}`
              : `Patient onboard · stop in the hospital bay · $${call.reward}${call.bonusLeft>0?` + $${call.bonus} bonus · ${clock(call.bonusLeft)} left`:' (bonus expired)'} · chain ${call.chain}`});
        else if (emergency?.notice() && inAmbulance) deliveryView?.update({kind:'emergency-offer',
          title:'Emergency shift',message:emergency.notice()!});
        else if (job) deliveryView?.update({kind:boarded?'vehicle-dropoff':'vehicle-pickup',title:job.job.title,
          message:boarded?'Stop in the marked area and press E to deliver.':assigned?'Return to the assigned vehicle.':'Get into the marked vehicle.'});
        else if (notice) deliveryView?.update({kind:'vehicle-offer',title:'Job ended',message:notice});
        else if (offer && choosingVehicle) deliveryView?.update({kind:'vehicle-offer',title:offer.title,message:`Accept vehicle job · $${offer.reward}`});
        else deliveryView?.update(objective);
        const ambulanceCar=driven.get(AMBULANCE_ID);
        const stop=call ? inAmbulance || !ambulanceCar ? call.stop
          : { ...drivenPose(ambulanceCar).position, name:'Ambulance' }
          : showCar?objectiveStop:objective?.stop;
        minimap?.setMissionPoint(stop ?? null, stop?.name);
        scene.setDeliveryMarker(stop && flightReady(stop.x,stop.z,.4) ? stop : null);
        scene.updateGoldenPalms(animationTime(timing.alpha), pose.position,
          progress.goldenPalms?.snapshot().collected ?? []);
        if (marketLease) {
          const cast = sampleMarketCast(animationTime(timing.alpha));
          for (const actor of marketCast) {
            const pose2 = cast.find(candidate => candidate.id === actor.id)?.pose;
            if (pose2) actor.visual.move(pose2);
          }
        }
      }
      if (hudWorkStart !== undefined) performanceTrace?.cpu('hud-minimap', hudWorkStart);
    };
    // Measure the raw footprint, not the capped streaming plan. Candidate
    // lenses need only project ground bounds; do not rebuild prefetch plans.
    const fitsView = (bounds: Bounds, protectedTiles: ReturnType<typeof tilesIn>) =>
      combined(protectedTiles, tilesIn(expandBounds(bounds, 4))).length <= tileBudget;
    const sampleZoom = (percent: number) => {
      scene.setCameraZoom(percent);
      return scene.getGroundViewBounds();
    };
    let previousPrefetchTarget: { x: number; z: number } | undefined;
    let nextPrefetchAt = 0;
    const traceSpan = <T>(kind: 'traffic' | 'residents-police' | 'streaming', run: () => T): T => {
      const start = performanceTrace?.hasFrame() ? performance.now() : undefined;
      const result = run();
      if (start !== undefined) performanceTrace?.cpu(kind, start);
      return result;
    };
    const prepareView = () => {
      // Request the actual rotated view before drawing; collision remains protected
      // independently and may backpressure the next fixed step while tiles load.
      const target = getPlayerPose(timing.alpha).position;
      scene.setCameraTarget(oceanComparison ? oceanComparison.camera() : flight.active() ? { ...target, y: target.y * .72 } : vehicleCamera ? initialSpawn : target,
        oceanComparison ? Math.PI : vehicleCamera?.yaw ?? cameraHeading.getYaw(timing.alpha));
      updateBoats();
      updateAmbulance();
      updateCruiser();
      const manualZoom = cameraZoom?.percent();
      const lensZoom = cameraLens.getZoom(timing.alpha);
      const requestedZoom = oceanComparison ? 100 : cameraLens.isClose() ? lensZoom : manualZoom ?? lensZoom;
      const before = requestedZoom < DEFAULT_CAMERA_ZOOM ? criticalTiles() : undefined;
      const wide = before
        ? fitDebugZoom(requestedZoom, sampleZoom, bounds => fitsView(bounds, before)) : null;
      if (wide && manualZoom !== undefined && !cameraLens.isClose()) cameraZoom?.limit(wide.percent);
      const bounds = wide?.value ?? sampleZoom(requestedZoom);
      flight.update(target, bounds, flightReady);
      updateProps(bounds);
      for(const id of adopted.keys()){
        if(id===mounted?.site.id)continue;
        const car=driven.get(id)!;
        const live=drivenPose(car).position, rendered=drivenPose(car,timing.alpha).position;
        if([live,rendered].every(p=>Math.hypot(p.x-target.x,p.z-target.z)>75 && !isPropInView(p,bounds))) releaseAdopted(id);
      }
      traceSpan('residents-police', () => {
        residents?.update(getPlayerPose().position,bounds,residentHazards(),residentGroundReady,routinePhase);
        wildlife?.update(getPlayerPose().position,bounds,wildlifeReady,
          { ...(ambientPhase ? {phase:ambientPhase} : {}), raining: atmosphereClock.weather.precipitation >= .15 });
      });
      traceSpan('traffic', () => traffic?.update(getPlayerPose().position,bounds,timing.alpha,physics.getStepCount()*PHYSICS_STEP_SECONDS,
        trafficBlockers(), point=>streaming.isReady(tilesIn(around(point,traffic.footprint))),routinePhase));
      updateOvernight(target,bounds,physics.getStepCount()*PHYSICS_STEP_SECONDS);
      traceSpan('residents-police', () => police?.update(getPlayerPose().position,bounds,(point,radius)=>flightReady(point.x,point.z,radius)));
      const eventSeconds = physics.getStepCount() * PHYSICS_STEP_SECONDS;
      const canStageEvent = !flight.active() && !aboard;
      if (cafeShelterEnabled) {
        const distance = Math.hypot(target.x - CAFE_PATIO.anchor.x, target.z - CAFE_PATIO.anchor.z);
        const tileReady = distance < 65 && streaming.isReady([world.getTileAt(CAFE_PATIO.anchor)]);
        if (tileReady && (distance < 52 || cafeGuests)) {
          cafeGuests ??= mountCafeGuests(scene);
          cafeShelter ??= createCafeShelter();
          cafeState = cafeShelter.step(eventSeconds, atmosphereClock.weather, !neighborhood?.interest() && !breakdown?.interest());
          cafeGuests.draw(cafeState.poses);
        } else if (cafeGuests) leaveCafePatio();
      }
      const eventSlot = canStageEvent && !cafeShelter?.busy();
      neighborhood?.update(eventSeconds, target, bounds, eventSlot && !breakdown?.interest());
      breakdown?.update(eventSeconds, target, bounds, eventSlot && !neighborhood?.interest());
      const protectedTiles = settleCollisionBudget(bounds);
      let finalBounds = bounds;
      // Actor interest can change the protected set between planning and update.
      if (wide && wide.percent < DEFAULT_CAMERA_ZOOM && !fitsView(bounds, protectedTiles)) {
        const adjusted = fitDebugZoom(wide.percent, sampleZoom, bounds => fitsView(bounds, protectedTiles));
        if (manualZoom !== undefined && !cameraLens.isClose()) cameraZoom?.limit(adjusted.percent);
        finalBounds = adjusted.value;
      }
      const requested = relevance(finalBounds, protectedTiles);
      const streamingStart = performanceTrace?.hasFrame() ? performance.now() : undefined;
      streaming.update(requested);
      const previous = previousPrefetchTarget;
      previousPrefetchTarget = {x:target.x,z:target.z};
      if (usePreparedTiles && previous) {
        const dx = target.x - previous.x, dz = target.z - previous.z, delta = Math.hypot(dx,dz);
        const now = performance.now();
        if (delta > .025 && now >= nextPrefetchAt && mapPreparation.canPrefetch() && streaming.isReady(requested.wanted)) {
          nextPrefetchAt = now + 150;
          const x = dx / delta * 24, z = dz / delta * 24;
          const wanted = new Set(requested.retained.map(tile => tile.id));
          const candidates = tilesIn({min:{x:finalBounds.min.x+x,z:finalBounds.min.z+z},
            max:{x:finalBounds.max.x+x,z:finalBounds.max.z+z}}).filter(tile => !wanted.has(tile.id));
          candidates.sort((a,b) => Math.hypot(a.bounds.min.x+20-target.x-x,a.bounds.min.z+20-target.z-z)
            - Math.hypot(b.bounds.min.x+20-target.x-x,b.bounds.min.z+20-target.z-z));
          for (const tile of candidates) {
            const {key,request} = tileRequest(tile);
            if (mapPreparation.prefetch(key, request)) break;
          }
        }
      }
      if (streamingStart !== undefined) performanceTrace?.cpu('streaming', streamingStart);
      return finalBounds;
    };
    let previousFrame: number | undefined, lightTime = 0, lastCountsAt = -Infinity;
    const loop = startFrameLoop({
      requestFrame: callback => requestAnimationFrame(callback),
      cancelFrame: id => cancelAnimationFrame(id),
      render: time => {
        if (paused) { clock.reset(); previousFrame = undefined; performanceTrace?.gap(); return; }
        if (debug.active()) resolutionBenchmark?.cancel('Close diagnostics and reload without the overlay.');
        if (debug.active()) actorStress?.cancel('Close diagnostics and reload without the overlay.');
        resolutionBenchmark?.tick(time);
        actorStress?.tick(time);
        if (debug.active()) rainComparison?.cancel('Close diagnostics and reload without the overlay.');
        rainComparison?.tick(time);
        if (debug.active()) oceanComparison?.cancel('Close diagnostics and reload without the overlay.');
        oceanComparison?.tick(time);
        if (debug.active()) realLoadBenchmark?.cancel('Close diagnostics and reload without the overlay.');
        realLoadBenchmark?.tick(time);
        const visibleTrace = performanceTrace?.active() && !document.hidden ? performanceTrace : undefined;
        if (document.hidden && performanceTrace?.active()) performanceTrace.gap();
        visibleTrace?.beginFrame(time, qualityTier);
        if (previousFrame !== undefined) lightTime += time - previousFrame;
        previousFrame = time;
        const lightStart = visibleTrace ? performance.now() : undefined;
        const lightPhase = scene.updateDayNight(lightTime);
        ambientPhase = lightPhase;
        if (routinesEnabled && lightPhase !== routinePhase) {
          routinePhase = lightPhase;
          nextOvernightUpdate = 0;
        }
        if (lightStart !== undefined) visibleTrace?.cpu('light-update', lightStart);
        minimap?.setPhase(lightPhase);
        const debugActive = debug.active();
        const simulationStart = debugActive || visibleTrace ? performance.now() : undefined;
        timing = clock.advance(time);
        // F117: zero health is death. Settle outside the fixed steps and
        // restart the exterior session at the hospital entrance.
        if (health && health.snapshot().current <= 0 && !changingWorld && !currentRoom) {
          if (dayNight?.running) progress.daylight += lightTime / 1000;
          void respawnAfterDeath();
        }
        if (simulationStart !== undefined) visibleTrace?.cpu('simulation', simulationStart);
        if (resolutionDrive && !groundComparison && visibleTrace) {
          const step = resolutionBenchmark?.traceDriveStep();
          if (step !== undefined) visibleTrace.captureDriveStep(step);
        }
        visibleTrace?.fixedSteps(timing.steps, timing.backlogSeconds * 1000,
          timing.steps >= MAX_FIXED_STEPS_PER_FRAME && timing.backlogSeconds >= PHYSICS_STEP_SECONDS);
        const physicsMs = simulationStart === undefined ? 0 : performance.now() - simulationStart;
        const preparationStart = visibleTrace ? performance.now() : undefined;
        const finalBounds = prepareView();
        if (preparationStart !== undefined) visibleTrace?.cpu('view-preparation', preparationStart);
        renderFrame(time, finalBounds);
        if (visibleTrace) {
          const counts = scene.getRenderCounts();
          const { triangles, drawCalls, counters, ...settings } = counts;
          visibleTrace.captureSettings(settings);
          visibleTrace.frameState({ ...scene.traceFeatureState(),
            weather: { precipitation: atmosphereClock.weather.precipitation, asphaltWetness: atmosphereClock.weather.asphaltWetness },
            phase: ambientPhase ?? null, position: getPlayerPose(timing.alpha).position,
            seated: seated(), driving: Boolean(mounted || aboard) });
          if (time - lastCountsAt >= 1000) {
            lastCountsAt = time;
            visibleTrace.frameCounts({
              activeTiles: streaming.getSnapshot().active,
              residents: residents?.snapshot().live.length ?? 0,
              trafficVehicles: traffic?.snapshot().live.length ?? 0,
              marketCast: marketCast.length,
              tracksActive: scene.trackSnapshot()?.active ?? 0,
            });
          }
          visibleTrace.endFrame(triangles, drawCalls, qualityTier, counters);
          if (!visibleTrace.active()) performancePanel?.update();
        }
        if (debugActive) debug.update(time, () => {
          const rendering = scene.getSnapshot();
          const tiles = streaming.getSnapshot();
          if (chunks?.enabled()) chunks.update(getPlayerPose(timing.alpha).position, scene.getGroundViewBounds(), tiles.tiles);
          return { backend: rendering.backend, triangles: rendering.triangles, drawCalls: rendering.drawCalls,
            activeTiles: tiles.active, pendingLoads: tiles.pendingLoads, actors: physics.getSnapshot().characters,
            physicsMs, quality: qualityLabel(rendering.qualityTier) };
        });
        publish();
      },
      onError: failScene,
    });
    const controls: Runtime = {
      blocked: () => !!fuelView?.isOpen() || !!workshopView?.isOpen() || !!dealerView?.isOpen() || !!marinaView?.isOpen() || !!motelView?.isOpen() || !!hospitalView?.isOpen() || !!marketView?.isOpen() || !!minimap?.isOpen() || !!combatInput?.wheelOpen(),
      resetInput() { resetInputs(); combatInput?.clear(); clock.reset(); previousFrame = undefined; },
      setPaused(next) { audio?.setPaused(next); },
      setAudio(settings) { audio?.setMuted(settings.muted); audio?.setVolume(settings.volume); audio?.setChannelVolumes(settings.channels); audioControls?.sync(); },
      setQuality: applyQuality,
      setPuddleReflections: scene.setPuddleReflections,
      setWireframeView: scene.setWireframeView,
      capturePlace,
    };
    return {
      backend: scene.backend, runtime: controls,
      async dispose() {
        loop.stop();
        audioControls?.dispose();
        audio?.dispose();
        transfer.clear();
        combatInput?.dispose();combatView?.dispose();combat?.dispose();
        realLoadBenchmark?.dispose();
        if (!resolutionDrive) resolutionBenchmark?.dispose();
        actorStress?.dispose();
        rainComparison?.dispose();
        oceanComparison?.dispose();
        cameraZoom?.dispose();
        chunks?.dispose();
        performanceTrace?.stop();
        debug.dispose();
        healthView?.dispose();
        walletView?.dispose();
        workshopView?.dispose();
        fuelView?.dispose();
        dealerView?.dispose();
        playerFishingArt?.dispose();
        marinaView?.dispose();
        motelView?.dispose();
        hospitalView?.dispose();
        deliveryView?.dispose();
        patientArt?.dispose();
        wantedView?.dispose();
        minimap?.dispose();
        cloudTransition?.dispose();
        touch?.dispose();
        input.dispose();
        vehicleHint.remove();
        mounted?.vehicle.dispose();
        mounted = null;
        for(const id of adopted.keys())releaseAdopted(id);
        aboard = false;
        boat = null;
        for (const craft of boats.values()) releaseBoat(craft);
        flight.dispose();
        try {
          try {
            try { try { try { try { leaveCafePatio(); } finally { neighborhood?.dispose(); } } finally { breakdown?.dispose(); } } finally { police?.dispose(); } }
            finally {
              try { wildlife?.dispose(); } finally {
                try { try { try { try { fixedAmbient?.dispose(); } finally { retailCast?.dispose(); } } finally { residents?.dispose(); } } finally { traffic?.dispose(); } }
                finally { for (const prop of interactiveProps.splice(0)) releaseProp(prop); }
              }
            }
          }
          finally { try { await streaming.dispose(); } finally { try { player.dispose(); } finally { physics.dispose(); } } }
        }
        finally { world.dispose(); try { await scene.dispose(); } finally { publish(); } }
      },
    };
  });
  // F117 death and F126 arrest share the session restart: settle,
  // end jobs, clear stolen/wanted with the fresh session, wake or
  // walk out at the authored respawn point.
  async function respawnAfterSettlement(place: { x: number; z: number },
      notice: string, daylightMinutes: number, heal: boolean): Promise<void> {
    if (changingWorld || hidden || destroyed || currentRoom) return;
    changingWorld = true;
    const token = ++transition;
    const valid = () => token === transition && !hidden && !destroyed;
    const progress = playthrough;
    if (heal) progress.health?.heal(100);
    progress.deliveries?.cancel();
    progress.vehicleJobs?.cancel();
    progress.emergency?.cancel();
    progress.stolen.clear();
    progress.daylight += daylightMinutes;
    progress.place = { ...place, worldRevision: worldDefinition.revision };
    progress.markSave();
    savePlaythrough(progress);
    deathNotice = notice;
    fade.dataset.covered = 'true';
    view.showSceneState('starting');
    try {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        await new Promise(resolve => setTimeout(resolve, 450));
      if (!valid()) return;
      await lifecycle.stop();
      if (!valid()) return;
      currentRoom = null;
      arrival = { ...place, y: ISLAND_SPAWN.y };
      const session = await lifecycle.start();
      if (session && valid()) {
        runtime = session.runtime;
        view.showSceneState('running', session.backend);
        showSaveFeedback(deathNotice ?? undefined);
        window.setTimeout(() => { if (valid()) showSaveFeedback(); }, 6000);
      }
    } catch (error) {
      if (valid()) failScene(error);
    } finally {
      if (valid()) {
        changingWorld = false;
        delete fade.dataset.covered;
      }
    }
  }
  async function respawnAfterDeath(): Promise<void> {
    if (changingWorld || hidden || destroyed || currentRoom) return;
    const progress = playthrough;
    // The bill is capped at the cash on hand; treatment takes an
    // hour of the day cycle.
    const fee = progress.wallet
      ? applyDeathSettlement(progress.wallet.snapshot().balance, progress.wallet.spend) : 0;
    await respawnAfterSettlement(HOSPITAL.respawn, fee > 0
      ? 'You woke up at the Town Hospital. Treatment bill $' + fee + '.'
      : 'You woke up at the Town Hospital.', 60, true);
  }
  async function respawnAfterArrest(stars: number): Promise<void> {
    if (changingWorld || hidden || destroyed || currentRoom) return;
    const progress = playthrough;
    // The fine is capped at the cash on hand; processing at the
    // police HQ takes two hours of the day cycle.
    const fine = progress.wallet
      ? applyArrestSettlement(progress.wallet.snapshot().balance, stars, progress.wallet.spend) : 0;
    await respawnAfterSettlement(COURTHOUSE.respawn, fine > 0
      ? 'Released from Police Headquarters. Fine $' + fine + '.'
      : 'Released from Police Headquarters.', 120, false);
  }
  async function changeWorld(next: Location | null): Promise<void> {
    if (changingWorld || hidden || destroyed || next === currentRoom) return;
    changingWorld = true;
    const previous = currentRoom;
    const token = ++transition;
    const valid = () => token === transition && !hidden && !destroyed;
    const arrive = (target: Location | null, outside: Location | null) => {
      currentRoom = target;
      arrival = target ? null : outside?.returnTo ?? null;
      return lifecycle.start();
    };
    fade.dataset.covered = 'true';
    view.showSceneState('starting');
    try {
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        await new Promise(resolve => setTimeout(resolve, 150));
      if (!valid()) return;
      await lifecycle.stop();
      if (!valid()) return;
      let session;
      try {
        session = await arrive(next, previous);
      } catch (error) {
        if (!valid()) return;
        console.warn('Openvice door transfer rolled back:', error);
        session = await arrive(previous, next);
      }
      if (session && valid()) {
        runtime = session.runtime;
        view.showSceneState('running', session.backend);
      }
    } catch (error) {
      if (valid()) failScene(error);
    } finally {
      if (valid()) {
        changingWorld = false;
        delete fade.dataset.covered;
      }
    }
  }
  async function startScene(): Promise<void> {
    if (!ready || hidden || destroyed || changingWorld || restarting || running || mapModes?.active()) return;
    const token = ++transition;
    view.showSceneState('starting');
    startupSplash?.show('Preparing the island…');
    try {
      const session = await lifecycle.start();
      if (session && token === transition && !hidden && !destroyed) {
        running = true;
        titleShown = false;
        runtime = session.runtime;
        pauseMenu?.hideTitle();
        touchPause?.show(true);
        touchFullscreen?.show(true);
        view.showSceneState('running', session.backend);
      }
    } catch (error: unknown) {
      if (token === transition && !destroyed) {
        view.showSceneState('failed');
        driveBenchmark?.cancel('The benchmark scene could not load. Reload to try again.');
        console.error('Openvice scene failed:', error);
      }
    } finally { if (token === transition) startupSplash?.hide(); }
  }
  async function stopScene(persist = true, preserveDrive = false): Promise<void> {
    startupSplash?.hide();
    if (!preserveDrive) { driveBenchmark?.dispose(); driveBenchmark = undefined; }
    const token = ++transition;
    if (running && persist && !changingWorld) {
      runtime?.capturePlace?.();
      savePlaythrough();
    }
    running = false;
    touchPause?.show(false);
    touchFullscreen?.show(false);
    runtime = null;
    pauseMenu?.close();
    paused = false;
    currentRoom = null;
    arrival = null;
    playthrough = createPlaythrough();
    changingWorld = false;
    delete fade.dataset.covered;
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
  const pageHide = (): void => {
    hidden=true;
    if(mapModes?.active()){titleShown=true;void mapModes.close().finally(()=>pauseMenu?.showTitle());}
    void stopScene();
  };
  const pageShow = (): void => { hidden = false; if (!titleShown) void startScene(); };
  const saveIfHidden = () => {
    if (document.hidden && running && !changingWorld) {
      runtime?.capturePlace?.();
      savePlaythrough();
    }
  };
  document.addEventListener('visibilitychange', saveIfHidden);
  window.addEventListener('pagehide', pageHide);
  window.addEventListener('pageshow', pageShow);
  import.meta.hot?.dispose(() => {
    driveBenchmark?.dispose(); driveBenchmark = undefined;
    destroyed = true;
    startupSplash?.dispose(); mapPreparation.dispose();
    unbind();
    fade.remove();
    launchMenu?.dispose();
    toolsLauncher.remove();
    pauseMenu?.dispose();
    touchPause?.dispose();
    touchFullscreen?.dispose();
    saveFeedback.remove();
    document.removeEventListener('visibilitychange', saveIfHidden);
    window.removeEventListener('pagehide', pageHide);
    window.removeEventListener('pageshow', pageShow);
    window.removeEventListener('keydown', wireframeKeydown);
    void mapModes?.close().catch(error=>console.error('Custom map teardown failed:',error));
    void lifecycle.dispose().catch(error => console.error('Openvice teardown failed:', error));
  });
  try {
    startupSplash?.show('Reading game assets…');
    assets = await loadAssetRegistry();
    props = createPropRegistry(assets);
    host.dataset.propDefinitions = String(props.definitions.length);
    const versions = await initializeApplication({
      checkRendering: checkRenderingDependency,
      initializePhysics: initializePhysicsDependency,
    });
    if (destroyed) return;
    ready = true;
    view.showReady(versions);
    view.showAssetRegistryReady(assets.models.length);
    // F147: title screen first on a normal boot; inspection, benchmark,
    // overview and smoke routes keep starting directly.
    if (menuEnabled && (!inspection || query.get('title') === '1') && !query.has('smoke') && !query.has('profile')) {
      titleShown = true;
      startupSplash?.hide();
      pauseMenu?.showTitle();
    } else await startScene();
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
    startupSplash?.hide();
    if (!destroyed) { view.showFailure(); view.showSceneState('failed'); }
    console.error('Openvice startup failed:', error);
  }
}

void start();
