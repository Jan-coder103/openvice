import { createPoiSigns } from './poi-signs.ts';
import type { PoiSign } from './poi-signs.ts';
import { loadCatalogMesh } from '../world/catalog-tile-art.ts';
import { BEACH_LIFE_SITES } from '../world/beach-life.ts';
import { mountCatalogBoxArt } from './catalog-box-art.ts';
import { prepareCatalogBoxArt, remainingFixtureBoxes, type CatalogBoxPlacement, type CatalogBoxArt } from '../world/catalog-box-art.ts';
import type { BenchmarkRenderScale } from '../profiling/resolution.ts';
import type { DriveUpscaling } from './drive-upscaling.ts';
import { ActorVisibilityPipeline } from './actor-visibility.ts';
import { PUBLIC_PARKING } from '../world/public-parking.ts';
import { skylineUpperOccludes } from '../world/skyline.ts';
import type { Bounds } from '../world/island.ts';
import { addBeachFixtures as mountBeachFixtures, prepareBeachUmbrellas } from './beach-fixtures.ts';
import type { BeachUmbrella } from '../world/beach-life.ts';
import { createLineFishing } from './line-fishing.ts';
import { CLOSE_CAMERA_ZOOM } from './camera.ts';
import { createGroundViewBounds } from './ground-view-bounds.ts';
import { createAnglerArt, createOrangeArt } from './neighborhood-art.ts';
import { measureRender } from './render-timing.ts';
import { createWebGlTiming } from './webgl-timing.ts';
import { createGpuTiming } from './gpu-timing.ts';
import type { GpuTimingDiagnostics, PerformanceTrace, RenderCounters } from '../profiling/trace.ts';
import { createAtmosphereLayer } from './atmosphere.ts';
import { createRainLayer } from './rain.ts';
import { createNightLights } from './night-lights.ts';
import type { NightLights, NightVehicleState } from './night-lights.ts';
import type { AtmosphereSample, SurfaceWaterSample, WeatherSample } from '../gameplay/weather.ts';
import { createDeliveryMarker } from './delivery-marker.ts';
import { createGoldenPalmArt } from './golden-palm-art.ts';
import { createMarketArt, type MarketCatalogArt } from './market-art.ts';
import { createEmergencyLights } from './emergency-lights.ts';
import type { EmergencyLightPose } from './emergency-lights.ts';
import { createSignalArt } from './signals.ts';
import type { SignalVisual } from '../traffic/signals';
import { createPoliceArt } from './police-art.ts';
import type { PoliceVisuals } from '../police/index.ts';
import { createCombatArt } from './combat-art.ts';
import { createJetSpray, type JetSprayPose } from './jet-spray.ts';
import { createTracks, type TrackFeed, type TrackSurfaceQuery } from './tracks.ts';
import { createPortsideSmoke } from './portside-smoke.ts';
import { createWindFarmArt } from './wind-farm-art.ts';
import { createQuarryArt } from './quarry-art.ts';
import { createCoastGuardArt } from './coast-guard-art.ts';
import { PORTSIDE } from '../world/portside.ts';
import { COAST_GUARD } from '../world/coast-guard.ts';
import type { CombatSlot, CombatVisuals, GroundPoint } from '../combat/index.ts';
import { createWildlifeLayer } from './wildlife.ts';
import type { WildlifeSite, WildlifeVisual } from '../wildlife/index';
import type { VehicleTransferSample } from '../vehicles/transfer';
import { getTransferArtPose } from './transfer-art.ts';
import { createAirfieldMarkings } from './airfield.ts';
import type { AirfieldMarking } from './airfield.ts';
import { createSurfaceFinishes, FINISH_ATTRIBUTE, FRAME_ATTRIBUTE } from './surface-texture.ts';
import type { GroundVariant } from './ground-maps.ts';
import { createResidentLayer } from './residents.ts';
import type { NpcDetail } from './resident-detail.ts';
import type { ResidentMotion, ResidentReactionPose, ResidentVisual } from '../pedestrians/index';
import { sampleResidentReaction } from './resident-reaction.ts';
import { createPropVisual, createSharedPropArt } from './props.ts';
import { createMaterialWarmup } from './material-warmup.ts';
import type { PropDefinition } from '../props/index';
import type { PhysicsPose, GroundDirections, SceneBox, StaticTriangleMesh } from '../core/index';
import type { FixtureBox, RoomBox } from '../world/interiors.ts';
import { isUnderFuelCanopy } from '../world/fuel-station.ts';
import { WORKSHOP, type WorkshopBox } from '../world/workshop.ts';
import { createVehicleDamageLayer } from './vehicle-damage.ts';
import type { VehicleDamageSnapshot, VehicleDamageVisual } from './vehicle-damage';
import { sampleDayNight } from './day-night.ts';
import type { DayNightClock, DayNightSample, LightPhase } from './day-night.ts';
import { createTerrainLight, FACE_ATTRIBUTE, terrainFacing, WATER_ATTRIBUTE } from './terrain-light.ts';
import { loadCoastalSky } from './coastal-sky.ts';
import { createWaterLayer } from './water.ts';
import { createRainCover } from './rain-cover.ts';
import { createWireframeView } from './wireframe-view.ts';
import { createOcclusionBubble, projectBubblePoint } from './occlusion-bubble.ts';
import type { BubblePoint } from './occlusion-bubble.ts';
import { createRainPuddles, GUTTER_ATTRIBUTE, gutterVertices } from './rain-puddles.ts';
import type { RainReflections } from './rain-reflections.ts';
import { createRainSky } from './rain-sky.ts';
import type { RainSky } from './rain-sky.ts';
import { COAST_ATTRIBUTE, islandCoastVertices } from './island-coasts.ts';
import { createRasterCoast, type RasterCoastData } from './raster-coasts.ts';
import type { GroundLayer } from './ground.ts';
import { createSunShadow } from './shadows.ts';
import type { ShadowSnapshot } from './shadows.ts';
import { bakeSun, shadowCasterBounds, SUN_ATTRIBUTE } from './shadow-plan.ts';
import type { GroundBounds } from './shadow-plan.ts';
export { createCameraHeading } from './camera.ts';
import { QUALITY_SETTINGS } from '../quality/index.ts';
import type { QualityTier } from '../quality/index';
import type { AssetRegistry } from '../assets/index';
import type { Planting } from '../world/vegetation';
import type { SceneryPlacement } from '../world/scenery';
import { createSceneryLayer, emptyScenerySnapshot } from './scenery.ts';
import type { ScenerySnapshot } from './scenery.ts';
import { createVegetationLayer, emptyVegetationSnapshot } from './vegetation.ts';
import type { VegetationSnapshot } from './vegetation.ts';
import {
  REVISION, WebGPURenderer, WebGPUBackend, WebGLBackend, Scene,
  OrthographicCamera, Mesh, PlaneGeometry, MeshBasicMaterial, RenderTarget,
  UnsignedByteType, CapsuleGeometry, Vector3,
  PerspectiveCamera, BoxGeometry, MeshStandardMaterial, Color, HemisphereLight, DirectionalLight, InstancedMesh, Object3D,
  EdgesGeometry, WireframeGeometry, LineBasicMaterial, LineSegments, Group, BufferGeometry, BufferAttribute,
  MeshBasicNodeMaterial, DoubleSide, Raycaster, Vector2,
} from 'three/webgpu';
import { diffuseColor, vec4 } from 'three/tsl';

/** Default startup checks the package API; persistent scene ownership arrives in F005. */
export function checkRenderingDependency(): string {
  if (typeof WebGPURenderer !== 'function') {
    throw new Error('Three.js WebGPURenderer export is unavailable.');
  }
  return REVISION;
}

/** R035/R055: provisional walking tuning; north is world -Z, east is +X. */
export const DEFAULT_WALKING_CAMERA = Object.freeze({ fov: 30, pitchDegrees: 55, distance: 50 });
export interface WalkingCameraConfig {
  readonly fov: number;
  readonly pitchDegrees: number;
  readonly distance: number;
}

/** Plain camera placement keeps engine handles inside rendering. */
export function getWalkingCameraPlacement(
  target: PhysicsPose['position'],
  config: WalkingCameraConfig = DEFAULT_WALKING_CAMERA,
  yaw = 0,
): { readonly position: PhysicsPose['position']; readonly target: PhysicsPose['position'] } {
  if (![target.x, target.y, target.z, config.fov, config.pitchDegrees, config.distance, yaw].every(Number.isFinite)
    || config.fov < 10 || config.fov > 60 || config.pitchDegrees < 10 || config.pitchDegrees > 85
    || config.distance < 5 || config.distance > 150) throw new Error('Invalid walking camera configuration.');
  const pitch = config.pitchDegrees * Math.PI / 180;
  return { target: { ...target }, position: { x: target.x + Math.sin(yaw) * Math.cos(pitch) * config.distance,
    y: target.y + Math.sin(pitch) * config.distance,
    z: target.z + Math.cos(yaw) * Math.cos(pitch) * config.distance } };
}

interface SceneLighting {
  readonly mode: 'neutral' | 'warm' | 'cycle';
  readonly phase?: LightPhase;
  readonly transition?: number;
  readonly shadowStrength?: number;
  readonly elevationDegrees: number;
  readonly direction: PhysicsPose['position'];
}

const COAST_SUN_ELEVATION = 22;
const coastSunAngle = COAST_SUN_ELEVATION * Math.PI / 180;
const LIGHTING = {
  neutral: {
    mode: 'neutral', elevationDegrees: Math.atan2(30, Math.hypot(15, 10)) * 180 / Math.PI,
    direction: { x: 15 / 35, y: 30 / 35, z: 10 / 35 },
  },
  warm: {
    mode: 'warm', elevationDegrees: COAST_SUN_ELEVATION,
    direction: { x: -Math.cos(coastSunAngle) * Math.SQRT1_2, y: Math.sin(coastSunAngle),
      z: Math.cos(coastSunAngle) * Math.SQRT1_2 },
  },
} as const satisfies Record<'neutral' | 'warm', SceneLighting>;

/** No shadow pass exists for inspection references, stopped scenes or the overview. */
const shadowless: ShadowSnapshot = Object.freeze({ enabled: false, mapWidth: 0, mapHeight: 0,
  texelWidth: 0, texelHeight: 0, window: null });

interface PlayerGait {
  fishingLift?:number;
  readonly reaction?: ResidentReactionPose;
  readonly motion: ResidentMotion; readonly yaw: number; readonly seconds: number;
  readonly swimming?: boolean; readonly transfer?: VehicleTransferSample;
  readonly riding?: { readonly lean: number };
  /** Bench-sitting pose blend, 0 standing to 1 seated. */
  readonly benchPose?: number;
  readonly weapon?: CombatSlot; readonly weaponVisuals?: CombatVisuals;
}

export interface MainSceneSnapshot {
  readonly backend: 'webgpu' | 'webgl2';
  readonly frames: number;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly qualityTier: QualityTier;
  readonly gpuBytes: number;
  readonly signalArt: ReturnType<ReturnType<typeof createSignalArt>['snapshot']> | null;
  readonly materialTextureBytes: number;
  readonly shadows: ShadowSnapshot;
  readonly finishedModels: readonly string[];
  readonly disposed: boolean;
  readonly playerArt: { readonly state: string; readonly motion: ResidentMotion; readonly yaw: number; readonly visible: boolean; readonly swimming: boolean; readonly transfer: VehicleTransferSample | null; readonly reaction: ResidentReactionPose | null; readonly benchPose: number };
  readonly terrainTiles: number;
  readonly vegetation: VegetationSnapshot;
  readonly scenery: ScenerySnapshot;
  readonly ambient: ScenerySnapshot;
  readonly vehicleDamage: VehicleDamageSnapshot;
  readonly groundTrackCounts: ReturnType<ReturnType<typeof createTracks>['counters']> | null;
  readonly groundBoundsQueries: ReturnType<ReturnType<typeof createGroundViewBounds>['snapshot']>;
  readonly vehicleDamageWork: ReturnType<ReturnType<typeof createVehicleDamageLayer>['diagnostics']>;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly rainStreaks: number;
  readonly rainReflections?: 'active' | 'idle' | 'fallback';
  readonly wireframe: boolean;
  readonly occlusionBubble: { readonly enabled: boolean; readonly occluded: boolean; readonly strength: number };
  readonly rainPuddles?: ReturnType<ReturnType<typeof createRainPuddles>['snapshot']>;
  readonly lampHeads?: readonly number[];
  readonly atmosphere?: ReturnType<ReturnType<typeof createAtmosphereLayer>['snapshot']>;
  readonly water?: ReturnType<ReturnType<typeof createWaterLayer>['snapshot']>;
  readonly ground?: ReturnType<GroundLayer['snapshot']>;
  readonly workshopRoofVisible?: boolean;
  readonly lighthouseBeam?: ReturnType<NightLights['lighthouseSnapshot']>;
  readonly airportLights?: ReturnType<NightLights['airportSnapshot']>;
  readonly windFarm?: ReturnType<ReturnType<typeof createWindFarmArt>['snapshot']>;
  readonly quarry?: ReturnType<ReturnType<typeof createQuarryArt>['snapshot']>;
  readonly coastGuard?: ReturnType<ReturnType<typeof createCoastGuardArt>['snapshot']>;
  readonly fuelCanopyTranslucent?: boolean;
  readonly skylineCrownHidden?: boolean;
  readonly skylineHiddenUpper?: readonly string[];
  readonly trafficArrowTriangles: number;
  readonly collisionVisuals: number;
  readonly hitboxVisuals: number;
  readonly vehicleHitboxes: Readonly<Record<string, 'mesh' | 'box'>>;
  readonly lighting: SceneLighting;
  readonly camera: { readonly fov: number; readonly aspect: number; readonly position: PhysicsPose['position'];
    readonly target: PhysicsPose['position']; readonly rotation: readonly number[]; readonly yaw: number; readonly zoomPercent: number };
}

interface SurfaceVisual {
  /** Explicit city surface classification, independent of signed elevations. */
  readonly waterDepth?: number;
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  readonly finish?: Float32Array;
  readonly frame?: Float32Array;
}

interface IslandSurface extends SurfaceVisual {
  /** False for city terrain/water: ground is not rain cover. */
  readonly rainCover?: boolean;
  readonly lighthouse?: true;
  readonly airport?: true;
  readonly fuelCanopy?: SurfaceVisual;
  readonly skylineUpper?: readonly (SurfaceVisual & {readonly id:string})[];
  readonly fallbacks?: readonly (SurfaceVisual & { readonly id: string })[];
  readonly collider: StaticTriangleMesh | null;
  readonly vehicleBarrier?: StaticTriangleMesh;
}

export type VehicleHitbox = { readonly id: string } & (
  { readonly mesh: StaticTriangleMesh } |
  { readonly halfExtents: PhysicsPose['position']; readonly pose: PhysicsPose }
);

/** Editor-only access to the same scene, material and camera pipeline. */
export interface EditorViewport {
  setCamera(position: PhysicsPose['position'], target: PhysicsPose['position']): void;
  mount(object: Object3D): void;
  invalidate(): void;
  /** Project a world point into normalized viewport coordinates for editor UI. */
  project(point: PhysicsPose['position']): { x: number; y: number } | null;
  pick(clientX: number, clientY: number, objects?: readonly Object3D[]): { point: PhysicsPose['position']; object: Object3D; distance: number } | null;
}

export interface MainScene {
  readonly editorViewport?: EditorViewport;
  readonly backend: 'webgpu' | 'webgl2';
  renderFrame(playerPose?: PhysicsPose, walkerVisible?: boolean, gait?: PlayerGait): void;
  readonly gpuTimingAvailable: boolean;
  readonly gpuTimingDiagnostics: GpuTimingDiagnostics;
  setOceanStyle(enabled: boolean): boolean;
  setRasterCoast(data:RasterCoastData):void;
  setBenchmarkRenderScale(scale: BenchmarkRenderScale, upscaling?: boolean): void;
  benchmarkSourceSize(): { width: number; height: number };
  getRenderCounts(): { triangles: number; drawCalls: number; cssWidth: number; cssHeight: number; pixelRatio: number; shadows: boolean; zoomPercent?: number; counters: RenderCounters };
  updateDayNight(milliseconds: number): LightPhase | undefined;
  /** Jump the day/night cycle to a new offset (progress reset). */
  setDayNightOffset(offsetSeconds: number): void;
  updateWeather(sample: WeatherSample, atmosphere: AtmosphereSample, focus: PhysicsPose['position'], seconds: number, surfaceWater: SurfaceWaterSample): void;
  setCameraTarget(target: PhysicsPose['position'], yaw: number): void;
  setCameraZoom(percent: number): void;
  getGroundDirections(): GroundDirections;
  setDeliveryMarker(point:(GroundPoint & { y?:number })|null):void;
  setPoiSigns(signs:readonly PoiSign[]):void;
  updateGoldenPalms(seconds:number, focus:{x:number;z:number}, collected:readonly string[]):void;
  addMarketArt(source: MarketCatalogArt): ReturnType<typeof createMarketArt>;
  pickGround(clientX:number,clientY:number):GroundPoint|null;
  setRainStyle(revised: boolean): void;
  setPuddleReflections(enabled: boolean): void;
  setWireframeView(enabled: boolean): void;
  rainShelterAt(point: PhysicsPose['position']): boolean;
  getGroundViewBounds(): { readonly min: { readonly x: number; readonly z: number }; readonly max: { readonly x: number; readonly z: number } };
  addIslandTile(tileId: string, data: IslandSurface, plantings?: readonly Planting[], scenery?: readonly SceneryPlacement[]): { hideFallback(id: string): void; dispose(): void };
  setQualityTier(tier: QualityTier): void;
  addWildlife(site: WildlifeSite, mode?: 'live' | 'static'): WildlifeVisual;
  prepareWildlife?: (site: WildlifeSite) => Promise<void> | undefined;
  /** Once, before the game loop: prepare the loaded scene in its actual render variants. */
  prepareInitialMaterials(): Promise<void>;
  wildlifeArt(): ReturnType<ReturnType<typeof createWildlifeLayer>['snapshot']>;
  addDecorations(placements: readonly SceneryPlacement[]): { dispose(): void };
  addFixtureBoxes(boxes: readonly FixtureBox[], catalogArt?: readonly CatalogBoxArt[]): { dispose(): void };
  addBeachFixtures(boxes: readonly RoomBox[], umbrellas: readonly BeachUmbrella[]): { dispose(): void };
  addLineFishing(): ReturnType<typeof createLineFishing>;
  addAnglerArt(): ReturnType<typeof createAnglerArt>;
  addOrangeArt(): ReturnType<typeof createOrangeArt>;
  addResident(id: string, uniform?: 'police' | 'retail'): ResidentVisual;
  residentArt(): ReturnType<ReturnType<typeof createResidentLayer>['snapshot']>;
  addProp(definition: PropDefinition): ReturnType<typeof createPropVisual>;
  addHazardLamps(placement: SceneryPlacement, size: readonly [number, number, number]): {
    showHazards(on: boolean): void; dispose(): void;
  };
  addVehicle(placement: SceneryPlacement, size: readonly [number, number, number], marker?: 'taxi'): { dispose(): void };
  getVehicleArtPose(id:string):{x:number;y:number;z:number}|null;
  moveVehicle(id: string, position: SceneryPlacement['position'], yaw: number, spin?: number, lean?: number, pitch?: number): void;
  /** F078: night lamps for driven vehicles; parked vehicles stay dark. */
  setVehicleNightState(id: string, state: NightVehicleState): void;
  /** F078: resident street-light glow/pool light; off when knocked over. */
  updateStreetLight(id: string, position: readonly [number, number, number], on: boolean, headOffset?: readonly [number, number, number]): void;
  removeStreetLight(id: string): void;
  hideVehicle(id: string): void;
  paintVehicle(id: string, paint: string): void;
  setVehicleDamage(vehicles: readonly VehicleDamageVisual[], seconds: number): void;
  setJetSpray(pose: JetSprayPose | null, dt: number): void;
  updateTracks(feed: TrackFeed, dt: number): void;
  trackSnapshot(): ReturnType<ReturnType<typeof createTracks>['snapshot']> | undefined;
  /** Cheap feature state for the performance trace; no snapshot building. */
  traceFeatureState(): { wireframe: boolean;
    bubble: { enabled: boolean; occluded: boolean; strength: number };
    tracks: { tier: string; feetSpawned: number; tyresSpawned: number } | null;
    ssr: 'active' | 'idle' | 'off' };
  /** F121: chimney smoke, distance-culled inside the layer. */
  setPortsideSmoke(seconds: number, point: { readonly x: number; readonly z: number }, phase?: LightPhase): void;
  setAmbientDetails(placements: readonly SceneryPlacement[]): void;
  setTrafficArrows(data: { readonly positions: Float32Array; readonly colors: Float32Array } | null): void;
  setDebugVisibility(visibility: { readonly collisions: boolean; readonly hitboxes: boolean }): void;
  setPoliceVisuals(art: PoliceVisuals): void;
  setEmergencyLights(pose: EmergencyLightPose | null, seconds: number): void;
  setTrafficSignals(heads: readonly SignalVisual[]): void;
  vehicleHitboxesEnabled(): boolean;
  shadowsEnabled(): boolean;
  /** Ground whose casters can shade the visible ground, or null without a shadow pass. */
  getShadowCasterBounds(view: GroundBounds): GroundBounds | null;
  setVehicleHitboxes(outlines: readonly VehicleHitbox[]): void;
  getSnapshot(): MainSceneSnapshot;
  dispose(): Promise<void>;
}

/** R001/R003/R010/R061: the persistent main scene; owns all its graphics resources. */
export async function createMainScene(
  host: HTMLElement,
  options: { readonly forceWebGL?: boolean; readonly onError: (error: unknown) => void;
    readonly trace?: () => PerformanceTrace | undefined;
    readonly editorExtent?: number;
    readonly editorArtChanged?: () => void;
    readonly obstacles?: readonly SceneBox[];
    readonly roomBoxes?: readonly RoomBox[];
    readonly roomCatalogBoxes?: readonly CatalogBoxPlacement[];
    readonly landmarkCatalogBoxes?: readonly CatalogBoxPlacement[];
    readonly beachCatalog?: boolean;
    readonly outdoorWeather?: boolean;
    /** F147: authored original-site FX; false on custom maps. */
    readonly originalSites?: boolean;
    readonly overviewBounds?: Bounds;
    readonly obliqueOverview?: boolean;
    readonly landmarkBoxes?: readonly WorkshopBox[];
    readonly combat?:boolean;
    readonly police?:boolean;
    readonly deliveries?:boolean; readonly goldenPalms?:boolean;
  readonly airfieldMarkings?: readonly AirfieldMarking[];
  readonly player?: SceneBox;
    readonly walkingCamera?: WalkingCameraConfig;
    readonly neutralLighting?: boolean;
    readonly dayNight?: DayNightClock;
    readonly originalMaterials?: boolean;
    readonly groundVariant?: GroundVariant;
    readonly fixedNpcDetail?: NpcDetail;
    readonly authoredCoasts?: boolean;
    readonly rasterCoast?: RasterCoastData;
    readonly fastRainReflections?: boolean;
    /** F147: ground-track surface source; default original island. */
    readonly trackSurface?: TrackSurfaceQuery;
    readonly originalOcean?: boolean;
    readonly benchmarkUpscaling?: boolean;
    readonly originalStaticBatches?: boolean;
    readonly originalActorVisibility?: boolean;
    readonly originalMaterialPreparation?: boolean;
    readonly legacyMaterialPreparation?: boolean;
    readonly previousMaterialPreparation?: boolean;
    /** Inspection reference: the same warm scene without the F041 shadow pass. */
    readonly originalShadows?: boolean;
    /** F131: player occlusion bubble; ?bubble=0 disables for A/B. */
    readonly occlusionBubble?: boolean;
    /** F147: building occluder for the bubble; default original solids. */
    readonly occlusionOccluder?: (eye: BubblePoint, player: BubblePoint) => boolean;
    readonly overview?: IslandSurface;
    readonly trafficSignals?: boolean; readonly vegetationAssets?: AssetRegistry; readonly staticScenery?: boolean; readonly cityCatalogScenery?: boolean; readonly residents?: boolean; readonly wildlife?: boolean },
): Promise<MainScene> {
  const lighting = options.neutralLighting ? LIGHTING.neutral : LIGHTING.warm;
  const warm = lighting.mode === 'warm';
  let cycle = warm && !options.overview ? options.dayNight : undefined;
  let sample: DayNightSample | undefined;
  let cycleStart: number | undefined, cycleMilliseconds = 0;
  const cameraConfig = { ...(options.walkingCamera ?? DEFAULT_WALKING_CAMERA) };
  let cameraPlacement = getWalkingCameraPlacement(options.player?.position ?? { x: 0, y: 0, z: 0 }, cameraConfig);
  const roomCatalog = await prepareCatalogBoxArt(options.roomCatalogBoxes ?? []);
  const landmarkCatalog = await prepareCatalogBoxArt(options.landmarkCatalogBoxes ?? []);
  const originalSites = options.originalSites !== false;
  const windCatalog=options.roomBoxes||options.editorExtent||!originalSites?undefined:await loadCatalogMesh('procedural-wind-turbine-tower');
  const beachCatalog=options.beachCatalog?await prepareBeachUmbrellas(BEACH_LIFE_SITES.flatMap(site=>site.umbrellas??[])):new Map();
  const renderer = new WebGPURenderer({ forceWebGL: options.forceWebGL ?? false, antialias: true });
  const scene = new Scene();
  const rain = options.outdoorWeather ? createRainLayer(scene) : undefined;
  const atmosphere = options.outdoorWeather ? createAtmosphereLayer(scene) : undefined;
  const reducedMotion = options.outdoorWeather ? host.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)') : undefined;
  const vehicleDamage = createVehicleDamageLayer(scene);
  const signalArt = options.trafficSignals && options.vegetationAssets ? createSignalArt(scene,options.vegetationAssets) : undefined;
  const deliveryMarker = options.deliveries ? createDeliveryMarker(scene) : undefined;
  const poiSigns=options.cityCatalogScenery&&options.deliveries?createPoiSigns(scene):undefined;
  const goldenPalmArt = options.goldenPalms ? createGoldenPalmArt(scene) : undefined;
  const policeArt = options.police ? createPoliceArt(scene) : undefined;
  const emergencyLights = options.overview || options.editorExtent || (!originalSites && !options.deliveries) ? undefined : createEmergencyLights(scene);
  const combatArt = options.combat ? createCombatArt(scene) : undefined;
  const jetSpray = options.overview || options.editorExtent || !originalSites ? undefined : createJetSpray(scene);
  const tracks = options.overview || options.editorExtent ? undefined : createTracks(scene, options.trackSurface);
  const portsideSmoke = options.overview || options.editorExtent || !originalSites ? undefined : createPortsideSmoke(scene);
  // F122: turbines stay up in the overview too; they are the landmark.
  const windFarm = options.roomBoxes || options.editorExtent || !originalSites ? undefined : createWindFarmArt(scene,windCatalog!);
  const quarry = options.roomBoxes || options.overview || options.editorExtent || !originalSites ? undefined : createQuarryArt(scene);
  const coastGuard = options.roomBoxes || options.overview || options.editorExtent || !originalSites ? undefined : createCoastGuardArt(scene);
  const background = new Color(options.roomBoxes ? '#172930' : warm ? '#268d9b' : '#218c9e');
  scene.background = background;
  const camera = new PerspectiveCamera(options.editorExtent ? 48 : cameraConfig.fov, 1, 0.1, options.editorExtent ? options.editorExtent * 5 : 300);
  // The experimental wet reflection path uses the gameplay camera for auxiliary passes.
  const actorVisibility = !options.overview && !options.originalActorVisibility
    && options.vegetationAssets && (options.player || options.residents || options.wildlife)
    ? new ActorVisibilityPipeline(camera) : undefined;
  if (actorVisibility) renderer.drawingPipeline = actorVisibility;
  let cameraYaw = 0;
  let followTargetY = 0;
  const follow = (target: PhysicsPose['position'], yaw = cameraYaw): void => {
    followTargetY = target.y;
    const focus = options.roomBoxes
      ? { x: target.x * .58, y: target.y, z: target.z * .43 }
      : target;
    cameraPlacement = getWalkingCameraPlacement(focus, cameraConfig, yaw);
    cameraYaw = yaw;
    camera.position.set(cameraPlacement.position.x, cameraPlacement.position.y, cameraPlacement.position.z);
    camera.rotation.set(-cameraConfig.pitchDegrees * Math.PI / 180, yaw, 0, 'YXZ');
  };
  follow(options.player?.position ?? cameraPlacement.target);
  let finishWarmupSetup!: () => void;
  const warmupSetup = new Promise<void>(resolve => { finishWarmupSetup = resolve; });
  const materialWarmup = options.vegetationAssets && !options.roomBoxes && !options.overview && !options.originalMaterialPreparation
    ? createMaterialWarmup(async root => {
      await warmupSetup;
      if (disposed) return;
      await renderer.compileAsync(root, camera, scene);
      if (!options.legacyMaterialPreparation && !disposed && qualityTier === 'high' && puddleReflectionsEnabled)
        await rainReflections?.prepare(root);
    }, options.trace) : undefined;
  const prepareAllSources = materialWarmup !== undefined && !options.legacyMaterialPreparation && !options.previousMaterialPreparation;
  const prepareSource = prepareAllSources ? materialWarmup?.prepareSource : undefined;
  const prepareTemplate = prepareSource ?? materialWarmup?.prepare;
  const residentLayer = (options.residents || options.player) && options.vegetationAssets
    ? createResidentLayer(scene,options.vegetationAssets,actorVisibility?.register,
      { focus:()=>cameraPlacement.target, ...(prepareSource ? {prepareMaterial:prepareSource} : {}), ...(options.fixedNpcDetail ? {fixedNpcDetail:options.fixedNpcDetail} : {}) }) : undefined;
  const playerRig = options.player ? residentLayer?.add('player', true, undefined, 1.08) : undefined;
  playerRig?.setVisible(false);
  let playerTransfer: VehicleTransferSample | null = null;
  let playerMotion: ResidentMotion = 'idle', playerYaw = 0, playerSwimming = false, playerVisible = !options.overview;
  let playerReaction: ResidentReactionPose | null = null;
  let playerBenchPose = 0;
  const terrainGroup = new Group();
  scene.add(terrainGroup);
  const wildlifeLayer = options.wildlife && options.vegetationAssets
    ? createWildlifeLayer(scene, options.vegetationAssets, actorVisibility?.register, prepareTemplate, prepareAllSources) : undefined;
  const sharedPropArt = options.vegetationAssets && !options.roomBoxes && !options.originalMaterialPreparation
    ? createSharedPropArt(options.vegetationAssets, prepareTemplate, prepareAllSources) : undefined;
  const vegetation = options.vegetationAssets && !options.roomBoxes
    ? createVegetationLayer(terrainGroup, options.vegetationAssets, options.trace, prepareTemplate, prepareAllSources, options.editorExtent ? {fallback:false,...(options.editorArtChanged?{changed:options.editorArtChanged}:{})} : undefined) : undefined;
  const sun = new DirectionalLight(warm ? 0xffd0a1 : 0xffffff, warm ? 2.45 : 2);
  sun.position.set(lighting.direction.x, lighting.direction.y, lighting.direction.z).multiplyScalar(35);
  // Neutral lighting, the layout overview and the inspection reference keep the original unshadowed grade.
  const shadows = warm && !options.overview && !options.originalShadows
    ? createSunShadow(sun, lighting.direction, () => renderer.shadowMap.enabled, cycle !== undefined) : undefined;
  renderer.shadowMap.enabled = Boolean(shadows) && QUALITY_SETTINGS.high.shadows;
  if (shadows) scene.add(sun.target);
  // Uniform grey faces darkened only by shadow visibility, triangle lines over.
  const wireframeView = createWireframeView(scene, renderer, () => sun.shadow,
    shadows?.visibility, shadows ? material => shadows.receive(material) : undefined);
  const fill = new HemisphereLight(warm ? 0xe2edff : 0xe4f6ff, warm ? 0x72685a : 0x51684d, warm ? 1.65 : 2);
  const terrainLight = cycle ? createTerrainLight(shadows) : undefined;
  const authoredCoasts = options.authoredCoasts === true && !options.overview;
  const rasterCoast = options.rasterCoast && !options.overview ? createRasterCoast(options.rasterCoast) : undefined;
  const coastalMaterials=authoredCoasts||!!rasterCoast;
  const coastalSky = cycle && coastalMaterials && !options.originalMaterials
    ? await loadCoastalSky().catch(() => undefined) : undefined;
  const water = cycle ? createWaterLayer(coastalMaterials, coastalSky, rasterCoast?.nodes) : undefined;
  let oceanStyle = true;
  const setOceanStyle = (enabled: boolean) => {
    oceanStyle = enabled;
    water?.setRevised(enabled);
    scene.backgroundNode = enabled ? coastalSky?.background ?? null : null;
    return coastalSky !== undefined;
  };
  setOceanStyle(!options.originalOcean);
  let precipitation = 0;
  let finishes: ReturnType<typeof createSurfaceFinishes> | undefined;
  let nightLights: NightLights | undefined;
  let rainSky: RainSky | undefined;
  const applyDayNight = (next: DayNightSample): void => {
    if (sample === next) return;
    sample = next;
    background.setRGB(...next.background);
    sun.color.setRGB(...next.beam);
    sun.intensity = next.beamIntensity;
    sun.shadow.intensity = next.shadowStrength;
    fill.color.setRGB(...next.sky);
    fill.groundColor.setRGB(...next.ground);
    fill.intensity = next.fillIntensity;
    terrainLight?.update(next);
    finishes?.setNightFactor(next.nightFactor);
    rainSky?.setLight(next);
    nightLights?.setNightFactor(next.nightFactor);
  };
  if (cycle) applyDayNight(sampleDayNight(cycle.offset));
  let rainReflections: RainReflections | undefined;
  let puddleReflectionsEnabled = true;
  let driveUpscaling: DriveUpscaling | undefined;
  let upscaleDrive = false;
  const reflectionInputs = options.fastRainReflections === true && !options.forceWebGL;
  const rainCover = options.outdoorWeather && !options.overview ? createRainCover() : undefined;
  const rainExposure = rainCover?.exposure();
  let revisedRain = true;
  const puddles = options.outdoorWeather && !options.overview && !options.originalMaterials ? createRainPuddles(rainExposure, !originalSites) : undefined;
  rainSky = puddles ? createRainSky(coastalSky) : undefined;
  if (sample) rainSky?.setLight(sample);
  const occlusionBubble = createOcclusionBubble(options.occlusionBubble !== false && !options.overview, options.occlusionOccluder);
  finishes = options.overview || options.originalMaterials ? undefined : createSurfaceFinishes(shadows, terrainLight, options.outdoorWeather, atmosphere?.shade, water, coastalMaterials, puddles, rainSky, rainExposure, occlusionBubble.apply, options.groundVariant, rasterCoast?.nodes);
  if (sample) finishes?.setNightFactor(sample.nightFactor);
  nightLights = cycle ? createNightLights(terrainGroup) : undefined;
  if (sample) nightLights?.setNightFactor(sample.nightFactor);
  const airfield = options.airfieldMarkings?.length
    ? createAirfieldMarkings(terrainGroup, options.airfieldMarkings, terrainLight, shadows) : null;
  const scenery = options.staticScenery && options.vegetationAssets
    ? createSceneryLayer(terrainGroup, options.vegetationAssets, finishes?.upgrade, options.trace, !options.originalStaticBatches, prepareSource, options.cityCatalogScenery === true,
      options.cityCatalogScenery ? {
        occlusionMask: occlusionBubble.apply,
        buildingRoof: (id, triangles) => {
          if (!rainCover) return;
          if (triangles) rainCover.add('glb:' + id, [triangles]);
          else rainCover.remove('glb:' + id);
        },
      } : undefined) : undefined;
  const ambient = options.staticScenery && options.vegetationAssets
    ? createSceneryLayer(terrainGroup, options.vegetationAssets, undefined, undefined, true, prepareSource) : undefined;
  const ambientHandles = new Map<string, { dispose(): void }>();
  const taxiRoofSigns = new Map<string, { sign: Mesh<BoxGeometry, MeshBasicMaterial>; height: number }>();
  const vehicleHandles = new Set<{ dispose(): void }>();
  const noFallbacks = new Map<string, Mesh>();
  const fallbackMeshes = new Set<Mesh>();
  const skylineUpperMeshes = new Map<string,Set<Mesh>>();
  const hiddenSkylineUpper = new Set<string>();
  const fuelCanopyMeshes = new Map<Mesh, Mesh['material']>();
  const translucentCanopy = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .20, depthWrite: false });
  let fuelCanopyTranslucent = false;
  const updateFuelCanopy = (mesh: Mesh, opaque: Mesh['material']) => {
    mesh.material = fuelCanopyTranslucent ? translucentCanopy : opaque;
    mesh.castShadow = !fuelCanopyTranslucent;
  };
  // The cycle supplies active terrain light; the reference removes only its baked direct sun.
  // The shadow pass borrows a caster's colorNode alpha, so the grade lives in the output hook.
  const grade = terrainLight?.grade() ?? shadows?.grade();
  const gradedTerrain = grade ? new MeshBasicNodeMaterial({ vertexColors: true }) : undefined;
  if (gradedTerrain && grade) {
    const gradedRgb = diffuseColor.rgb.mul(grade);
    const graded = vec4(water ? water.shade(gradedRgb) : gradedRgb, diffuseColor.a);
    if (atmosphere) gradedTerrain.fog = false;
    gradedTerrain.outputNode = atmosphere ? atmosphere.shade(graded) : graded;
    shadows?.receive(gradedTerrain);
  }
  if (gradedTerrain) occlusionBubble.apply(gradedTerrain);
  if (finishes) occlusionBubble.apply(finishes.terrainMaterial);
  const surfaceMaterial = gradedTerrain ?? new MeshBasicMaterial({ vertexColors: true });
  const createSurface = (data: SurfaceVisual): Mesh => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
    const bake = warm && !cycle ? bakeSun(data.positions, data.colors, lighting.direction) : undefined;
    geometry.setAttribute('color', new BufferAttribute(bake?.colors ?? data.colors, 3));
    if (authoredCoasts) geometry.setAttribute(COAST_ATTRIBUTE, new BufferAttribute(islandCoastVertices(data.positions), 4));
    // Tier changes reuse the existing attributes and never rebuild tile colors.
    if (bake) geometry.setAttribute(SUN_ATTRIBUTE, new BufferAttribute(bake.facing, 1));
    if (cycle) {
      const { facing, water } = terrainFacing(data.positions);
      if (data.waterDepth !== undefined) water.fill(data.waterDepth);
      const normals = new BufferAttribute(facing, 3);
      geometry.setAttribute(FACE_ATTRIBUTE, normals);
      if (reflectionInputs) geometry.setAttribute('normal', normals);
      geometry.setAttribute(WATER_ATTRIBUTE, new BufferAttribute(water, 1));
    }
    if (!cycle && reflectionInputs) geometry.computeVertexNormals();
    if (finishes && data.finish?.some(id => id !== 0)) {
      geometry.setAttribute(FINISH_ATTRIBUTE, new BufferAttribute(data.finish, 1));
      geometry.setAttribute(FRAME_ATTRIBUTE, new BufferAttribute(
        data.frame ?? new Float32Array(data.positions.length / 3 * 2), 2));
      if (puddles) geometry.setAttribute(GUTTER_ATTRIBUTE, new BufferAttribute(gutterVertices(data.positions), 1));
      return new Mesh(geometry, finishes.terrainMaterial);
    }
    return new Mesh(geometry, surfaceMaterial);
  };
  const overviewMesh = options.overview ? createSurface(options.overview) : undefined;
  const overviewCamera = new OrthographicCamera(-1, 1, 1, -1, 809, 925);
  if (overviewMesh) {
    scene.add(overviewMesh);
    terrainGroup.visible = false;
    const b = options.overviewBounds;
    const x = b ? (b.min.x + b.max.x) / 2 : 0, z = b ? (b.min.z + b.max.z) / 2 : -15;
    overviewCamera.position.set(x, 900, z);
    overviewCamera.up.set(0, 0, -1);
    if (options.obliqueOverview) {
      overviewCamera.position.set(x+180,740,z+480);
      overviewCamera.up.set(0,1,0);
      overviewCamera.near=740;
      overviewCamera.far=1050;
    }
    overviewCamera.lookAt(x, 0, z);
    overviewCamera.updateProjectionMatrix();
  }
  scene.add(sun, fill);
  const obstacleGeometry = new BoxGeometry(1, 1, 1);
  const obstacleMaterial = new MeshStandardMaterial({ color: '#b5a58b', roughness: 1 });
  for (const box of options.obstacles ?? []) {
    const mesh = new Mesh(obstacleGeometry, obstacleMaterial);
    mesh.position.set(box.position.x, box.position.y, box.position.z);
    mesh.scale.set(box.halfExtents.x * 2, box.halfExtents.y * 2, box.halfExtents.z * 2);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const roomMaterials = new Map<string, MeshStandardMaterial>();
  const boxMaterial = (color: string) => {
    let material = roomMaterials.get(color);
    if (!material) {
      material = new MeshStandardMaterial({ color, roughness: .88 });
      roomMaterials.set(color, material);
    }
    return material;
  };
  let roomBatch:InstancedMesh|undefined;
  const roomCatalogVisual = mountCatalogBoxArt(scene,roomCatalog,false);
  const landmarkCatalogVisual = mountCatalogBoxArt(scene,landmarkCatalog,true);
  const roomBoxes = remainingFixtureBoxes(options.roomBoxes ?? [],roomCatalog);
  if (roomBoxes.length >= 80) {
    // A tile, record sleeve or trim strip is not a separate submission.
    const batch = new InstancedMesh(obstacleGeometry, boxMaterial('#ffffff'), roomBoxes.length);
    const transform = new Object3D(), tint = new Color();
    for (const [i, { position:p,halfExtents:h,color }] of roomBoxes.entries()) {
      transform.position.set(p.x,p.y,p.z);
      transform.scale.set(h.x*2,h.y*2,h.z*2);
      transform.updateMatrix();
      batch.setMatrixAt(i,transform.matrix);
      batch.setColorAt(i,tint.set(color));
    }
    batch.computeBoundingSphere();
    scene.add(batch);
    roomBatch = batch;
  } else for (const box of roomBoxes) {
    const mesh = new Mesh(obstacleGeometry, boxMaterial(box.color));
    const { position: p, halfExtents: h } = box;
    mesh.position.set(p.x, p.y, p.z);
    mesh.scale.set(h.x * 2, h.y * 2, h.z * 2);
    scene.add(mesh);
  }
  const landmarkBoxes = options.landmarkBoxes;
  const landmarkBatches = new Map<WorkshopBox['part'], InstancedMesh>();
  if (landmarkBoxes?.length) {
    const transform = new Object3D();
    const tint = new Color();
    for (const part of ['paint', 'shell', 'cutaway'] as const) {
      const boxes = remainingFixtureBoxes(landmarkBoxes,landmarkCatalog).filter(box => box.part === part);
      if (!boxes.length) continue;
      const batch = new InstancedMesh(obstacleGeometry, boxMaterial('#ffffff'), boxes.length);
      for (const [i, box] of boxes.entries()) {
        transform.position.copy(box.position);
        transform.scale.copy(box.halfExtents).multiplyScalar(2);
        transform.updateMatrix();
        batch.setMatrixAt(i, transform.matrix);
        batch.setColorAt(i, tint.set(box.color));
      }
      batch.computeBoundingSphere();
      batch.castShadow = part !== 'paint';
      batch.receiveShadow = true;
      landmarkBatches.set(part, batch);
      scene.add(batch);
    }
  }
  const workshopRoof = landmarkCatalogVisual.roof ?? landmarkBatches.get('cutaway');
  const playerGeometry = options.player ? new CapsuleGeometry(options.player.halfExtents.x, (options.player.halfExtents.y - options.player.halfExtents.x) * 2, 4, 8) : undefined;
  const playerMaterial = new MeshStandardMaterial({ color: '#285dce', roughness: 0.8 });
  const player = playerGeometry ? new Mesh(playerGeometry, playerMaterial) : undefined;
  if (player) player.castShadow = player.receiveShadow = true;
  const playerAnchor = new Group();
  if (player && options.player) {
    playerAnchor.position.set(options.player.position.x, options.player.position.y, options.player.position.z);
    playerAnchor.visible = !overviewMesh;
    scene.add(player, playerAnchor);
  }
  const groundDirections: GroundDirections = { right: { x: 1, z: 0 }, up: { x: 0, z: -1 } };
  const terrain = new Map<Mesh, StaticTriangleMesh | null>();
  const meshOutline = (data: StaticTriangleMesh, material: LineBasicMaterial): LineSegments => {
    const source = new BufferGeometry();
    source.setAttribute('position', new BufferAttribute(data.vertices, 3));
    source.setIndex(new BufferAttribute(data.indices, 1));
    try { return new LineSegments(new WireframeGeometry(source), material); }
    finally { source.dispose(); }
  };
  let collisionLayer: {
    group: Group;
    geometry: EdgesGeometry;
    material: LineBasicMaterial;
    tiles: Map<Mesh, LineSegments>;
  } | undefined;
  let hitboxLayer: {
    lines: readonly LineSegments[];
    vehicleGeometry?: EdgesGeometry;
    vehicles: Map<string, { mesh?: StaticTriangleMesh; line: LineSegments }>;
    geometries: readonly (EdgesGeometry | WireframeGeometry)[];
    material: LineBasicMaterial;
  } | undefined;
  const boxOutline = (box: SceneBox, geometry: EdgesGeometry, material: LineBasicMaterial): LineSegments => {
    const lines = new LineSegments(geometry, material);
    lines.position.set(box.position.x, box.position.y, box.position.z);
    lines.scale.set(box.halfExtents.x * 2, box.halfExtents.y * 2, box.halfExtents.z * 2);
    return lines;
  };
  let trafficArrows: Mesh<BufferGeometry, MeshBasicMaterial> | undefined;
  const setTrafficArrows: MainScene['setTrafficArrows'] = data => {
    if (trafficArrows) {
      trafficArrows.removeFromParent();
      trafficArrows.geometry.dispose();
      trafficArrows.material.dispose();
      trafficArrows = undefined;
    }
    if (!data || !data.positions.length || disposed) return;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
    geometry.setAttribute('color', new BufferAttribute(data.colors, 3));
    const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, depthWrite: false, toneMapped: false });
    trafficArrows = new Mesh(geometry, material);
    trafficArrows.renderOrder = 2;
    scene.add(trafficArrows);
  };
  const disposeCollisions = (): void => {
    if (!collisionLayer) return;
    collisionLayer.group.removeFromParent().clear();
    for (const lines of collisionLayer.tiles.values()) lines.geometry.dispose();
    collisionLayer.tiles.clear();
    collisionLayer.geometry.dispose();
    collisionLayer.material.dispose();
    collisionLayer = undefined;
  };
  const disposeHitboxes = (): void => {
    if (!hitboxLayer) return;
    hitboxLayer.lines.forEach(line => line.removeFromParent());
    for (const { line, mesh } of hitboxLayer.vehicles.values()) {
      line.removeFromParent();
      if (mesh) line.geometry.dispose();
    }
    hitboxLayer.vehicleGeometry?.dispose();
    hitboxLayer.geometries.forEach(geometry => geometry.dispose());
    hitboxLayer.material.dispose();
    hitboxLayer = undefined;
  };
  const setDebugVisibility: MainScene['setDebugVisibility'] = visibility => {
    if (!visibility.collisions) disposeCollisions();
    if (!visibility.hitboxes) disposeHitboxes();
    if (disposed) return;
    if (visibility.collisions && !collisionLayer) {
      const group = new Group();
      group.renderOrder = 1;
      const geometry = new EdgesGeometry(obstacleGeometry);
      const material = new LineBasicMaterial({ color: '#bdfd73', depthTest: false, depthWrite: false, ...(options.editorExtent?{transparent:true,opacity:.32}:{}) });
      const tiles = new Map<Mesh, LineSegments>();
      for (const box of options.obstacles ?? []) group.add(boxOutline(box, geometry, material));
      for (const box of [...(options.roomBoxes ?? []), ...(landmarkBoxes ?? [])]) if (box.solid) group.add(boxOutline(box, geometry, material));
      for (const [tile, collider] of terrain) {
        if (!collider) continue;
        const line = meshOutline(collider, material);
        tiles.set(tile, line);
        group.add(line);
      }
      collisionLayer = { group, geometry, material, tiles };
      scene.add(group);
    }
    if (visibility.hitboxes && !hitboxLayer) {
      const material = new LineBasicMaterial({ color: '#ffcb73', depthTest: false, depthWrite: false });
      const geometries: (EdgesGeometry | WireframeGeometry)[] = [];
      const lines: LineSegments[] = [];
      if (player && playerGeometry) {
        const capsule = new WireframeGeometry(playerGeometry);
        const playerOutline = new LineSegments(capsule, material);
        playerAnchor.add(playerOutline);
        geometries.push(capsule);
        lines.push(playerOutline);
      }
      for (const line of lines) line.renderOrder = 2;
      hitboxLayer = { lines, geometries, material, vehicles: new Map() };
    }
  };
  const setVehicleHitboxes: MainScene['setVehicleHitboxes'] = outlines => {
    const layer = hitboxLayer;
    if (!layer) return;
    const active = new Map(outlines.map(outline => [outline.id, outline]));
    for (const [id, cached] of layer.vehicles) {
      const current = active.get(id);
      if (current && cached.mesh === ('mesh' in current ? current.mesh : undefined)) continue;
      cached.line.removeFromParent();
      if (cached.mesh) cached.line.geometry.dispose();
      layer.vehicles.delete(id);
    }
    for (const outline of outlines) {
      let line = layer.vehicles.get(outline.id)?.line;
      if (!line) {
        const mesh = 'mesh' in outline ? outline.mesh : undefined;
        line = mesh ? meshOutline(mesh, layer.material)
          : new LineSegments(layer.vehicleGeometry ??= new EdgesGeometry(obstacleGeometry), layer.material);
        line.renderOrder = 2;
        scene.add(line);
        layer.vehicles.set(outline.id, mesh ? { line, mesh } : { line });
      }
      if (!('mesh' in outline)) {
        const { position, rotation } = outline.pose;
        const { x, y, z } = outline.halfExtents;
        line.position.set(position.x, position.y, position.z);
        line.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
        line.scale.set(x * 2, y * 2, z * 2);
      }
    }
  };
  let initialized = false;
  let disposed = false;
  let disposal: Promise<void> | undefined;
  let observer: ResizeObserver | undefined;
  let frames = 0;
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let benchmarkRenderScale: BenchmarkRenderScale = 1;
  let qualityTier: QualityTier = 'high';
  const resize = (): void => {
    if (disposed) return;
    const rect = host.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(rect.width));
    const nextHeight = Math.max(1, Math.round(rect.height));
    const ratio = (window.devicePixelRatio || 1) * QUALITY_SETTINGS[qualityTier].pixelScale * benchmarkRenderScale;
    if (width === nextWidth && height === nextHeight && pixelRatio === ratio) return;
    width = nextWidth;
    height = nextHeight;
    pixelRatio = ratio;
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const b = options.overviewBounds;
    const halfWidth = b ? Math.max((b.max.x - b.min.x) / 2 + 20, ((b.max.z - b.min.z) / 2 + 20) * camera.aspect)
      : Math.max(510, 277 * camera.aspect);
    const halfHeight = halfWidth / camera.aspect;
    overviewCamera.left = -halfWidth;
    overviewCamera.right = halfWidth;
    overviewCamera.bottom = -halfHeight;
    overviewCamera.top = halfHeight;
    overviewCamera.updateProjectionMatrix();
  };
  const contextLost = (): void => {
    if (!disposed) options.onError(new Error('Graphics context lost. Restart the scene to retry.'));
  };
  const dispose = (): Promise<void> => {
    if (disposal) return disposal;
    disposed = true;
    finishWarmupSetup();
    observer?.disconnect();
    window.removeEventListener('resize', resize);
    disposal = (async () => {
      if (materialWarmup) await materialWarmup.stop();
      setTrafficArrows(null);
      disposeCollisions();
      disposeHitboxes();
      wildlifeLayer?.dispose();
      residentLayer?.dispose();
      vegetation?.dispose();
      for (const handle of vehicleHandles) handle.dispose();
      sharedPropArt?.dispose();
      scenery?.dispose();
      vehicleDamage.dispose();
      combatArt?.dispose();
      jetSpray?.dispose();
      tracks?.dispose();
      portsideSmoke?.dispose();
      windFarm?.dispose();
      quarry?.dispose();
      coastGuard?.dispose();
      policeArt?.dispose();
      emergencyLights?.dispose();
      deliveryMarker?.dispose();poiSigns?.dispose();
      goldenPalmArt?.dispose();
      signalArt?.dispose();
      airfield?.dispose();
      for (const handle of ambientHandles.values()) handle.dispose();
      ambientHandles.clear();
      ambient?.dispose();
      for (const mesh of fallbackMeshes) mesh.geometry.dispose();
      fallbackMeshes.clear();
      for (const mesh of fuelCanopyMeshes.keys()) mesh.geometry.dispose();
      fuelCanopyMeshes.clear();
      for (const group of skylineUpperMeshes.values()) for(const mesh of group)mesh.geometry.dispose();
      skylineUpperMeshes.clear();
      hiddenSkylineUpper.clear();
      translucentCanopy.dispose();
      rain?.dispose();
      rainCover?.dispose();
      rainReflections?.dispose();
      water?.dispose();
      rasterCoast?.dispose();
      coastalSky?.panorama.dispose();
      driveUpscaling?.dispose();
      atmosphere?.dispose();
      nightLights?.dispose();
      scene.clear();
      for (const mesh of terrain.keys()) mesh.geometry.dispose();
      terrain.clear();
      overviewMesh?.geometry.dispose();
      renderer.shadowMap.enabled = false;
      shadows?.dispose();
      surfaceMaterial.dispose();
      wireframeView.dispose();
      finishes?.dispose();
      for (const batch of landmarkBatches.values()) batch.dispose();
      obstacleGeometry.dispose();
      obstacleMaterial.dispose();
      roomBatch?.dispose();
      roomCatalogVisual.dispose(); landmarkCatalogVisual.dispose();
      for (const material of roomMaterials.values()) material.dispose();
      playerGeometry?.dispose();
      playerMaterial.dispose();
      try {
        if (initialized) await renderer.dispose();
        else {
          const backend = renderer.backend as typeof renderer.backend & { dispose(): Promise<void> };
          try { await backend.dispose(); }
          catch { /* Preserve failed initialization when engine cleanup internals are unset. */ }
        }
      } finally { renderer.domElement.remove(); }
    })();
    return disposal;
  };
  try {
    await renderer.init();
    initialized = true;
    const backend = renderer.backend instanceof WebGPUBackend ? 'webgpu'
      : renderer.backend instanceof WebGLBackend ? 'webgl2' : undefined;
    if (!backend) throw new Error('Unexpected main scene backend.');
    if (backend === 'webgpu' && options.fastRainReflections && rainSky && finishes?.reflectionMask) {
      const { createRainReflections } = await import('./rain-reflections.ts');
      rainReflections = createRainReflections(renderer, scene, camera, rainSky, finishes.terrainMaterial, finishes.reflectionMask);
    }
    if (options.benchmarkUpscaling && backend === 'webgpu') {
      const { createDriveUpscaling } = await import('./drive-upscaling.ts');
      driveUpscaling = createDriveUpscaling(renderer, scene, camera);
    }
    const reflectionsActive = () => !wireframeView.snapshot().enabled && puddleReflectionsEnabled && rainReflections !== undefined && qualityTier === 'high' && puddles?.visible() === true;
    const gpuTiming = createGpuTiming(renderer, backend === 'webgpu');
    const glTiming = backend === 'webgl2' && renderer.backend instanceof WebGLBackend
      ? createWebGlTiming((renderer.backend as unknown as { getContext(): WebGL2RenderingContext }).getContext()) : undefined;
    renderer.domElement.setAttribute('aria-label', options.editorExtent ? 'City 3D viewport' : 'Main world view');
    renderer.onDeviceLost = contextLost;
    host.append(renderer.domElement);
    resize();
    observer = new ResizeObserver(resize);
    observer.observe(host);
    window.addEventListener('resize', resize);
    const boundsReader = createGroundViewBounds(camera, () => followTargetY);
    const groundViewBounds = boundsReader.read;
    // renderer.info resets per render, so wireframe face+line counts are
    // summed here; otherwise only the line pass would be reported.
    let wireframeCounts: { triangles: number; drawCalls: number } | null = null;
    const renderDirect = () => {
      if (!wireframeView.snapshot().enabled) {
        wireframeCounts = null;
        renderer.render(scene, overviewMesh ? overviewCamera : camera);
        return;
      }
      let triangles = 0, drawCalls = 0;
      wireframeView.render(() => {
        renderer.render(scene, overviewMesh ? overviewCamera : camera);
        triangles += renderer.info.render.triangles;
        drawCalls += renderer.info.render.drawCalls;
      });
      wireframeCounts = { triangles, drawCalls };
    };
    const renderFrame = (playerPose?: PhysicsPose, walkerVisible = true,
      gait: PlayerGait = { motion: 'idle', yaw: 0, seconds: 0 }): void => {
      if (disposed) return;
      const candidate = options.trace?.();
      const trace = candidate?.hasFrame() ? candidate : undefined;
      if (player && playerPose) {
        const handoff = gait.transfer;
        playerTransfer = handoff ?? null;
        playerVisible = (walkerVisible || gait.riding !== undefined || handoff !== undefined) && !overviewMesh;
        playerMotion = handoff ? 'idle' : gait.motion;
        playerReaction = handoff ? null : gait.reaction ?? null;
        playerSwimming = gait.swimming ?? false;
        playerBenchPose = handoff ? 0 : gait.benchPose ?? 0;
        playerYaw = handoff?.yaw ?? gait.yaw;
        const avatarSwimming = !handoff && playerSwimming;
        const riding = !handoff ? gait.riding : undefined;
        const { position } = playerPose;
        if (fuelCanopyMeshes.size) {
          const translucent = isUnderFuelCanopy(position, fuelCanopyTranslucent);
          if (translucent !== fuelCanopyTranslucent) {
            fuelCanopyTranslucent = translucent;
            for (const [mesh, opaque] of fuelCanopyMeshes) updateFuelCanopy(mesh, opaque);
            shadows?.invalidate();
          }
        }
        if (workshopRoof) {
          const close = Math.hypot(position.x - WORKSHOP.x, position.z - WORKSHOP.z) <
            (workshopRoof.visible ? 5.7 : 6.3);
          const roofVisible = !close || position.y >= 3.65;
          if (roofVisible !== workshopRoof.visible) {
            workshopRoof.visible = roofVisible;
            shadows?.invalidate();
          }
        }
        const halfHeight = options.player!.halfExtents.y;
        const x = handoff?.x ?? position.x, z = handoff?.z ?? position.z;
        // Physics ground is y=0, pavement top .032 (sidewalk .172 with the
        // curb lift already in position.y): feet rest on the pavement. A
        // prone capsule center sits lower; the rig anchors at the feet.
        const prone = playerReaction !== null &&
          (playerReaction.stage === 'get-up' || playerReaction.progress >= .5);
        const footY = handoff?.y ?? (riding ? position.y - halfHeight - .22 : avatarSwimming ? position.y - .1
          : prone ? position.y - (options.player!.halfExtents.x + .08) + .032 : position.y - halfHeight + .032);
        playerRig?.setVisible(playerVisible);
        const actorStart = trace && playerRig ? performance.now() : undefined;
        playerRig?.move({ ...gait, x, z, yaw: playerYaw, swimming: avatarSwimming,
          motion: avatarSwimming ? 'idle' : playerMotion, footY });
        if (actorStart !== undefined) trace?.cpu('actor-animation', actorStart);
        // The visible fallback follows the animation; F3 still follows the
        // actual capsule only, never a seated or presentation-only figure.
        const fallbackPose = handoff ? getTransferArtPose(handoff) : null;
        const scaleY = riding ? .68 : 1 - .34 * (fallbackPose?.bend ?? 0) - .3 * playerBenchPose;
        player.scale.set(1, scaleY, 1);
        player.rotation.set(playerReaction ? sampleResidentReaction(playerReaction).pitch
            : avatarSwimming ? Math.PI / 2 : fallbackPose?.lean ?? 0,
          avatarSwimming || handoff || riding || playerReaction || playerBenchPose ? playerYaw : 0, riding?.lean ?? 0, 'YXZ');
        player.position.set(x, handoff || riding || playerBenchPose ? footY + halfHeight * scaleY : position.y + (avatarSwimming ? 0 : .032), z);
        player.visible = playerVisible && playerRig?.state() !== 'ready';
        playerAnchor.visible = walkerVisible && !overviewMesh;
        playerAnchor.position.set(position.x, position.y, position.z);
        follow(playerPose.position);
      }
      if(skylineUpperMeshes.size && playerPose){
        const {x,y,z}=playerPose.position;
        const target={x,y:y+.35,z};
        let changed=false;
        for(const [id,group] of skylineUpperMeshes){
          const deck=PUBLIC_PARKING.deck;
          const hall=PORTSIDE.warehouse;
          const hangar=COAST_GUARD.hangar;
          const hidden=id==='coast-guard-hangar'
            ? target.x>=hangar.l && target.x<=hangar.r
              && target.z>=hangar.n && target.z<=hangar.s && target.y<hangar.h
            : id==='portside-warehouse'
            ? target.x>=hall.min.x && target.x<=hall.max.x
              && target.z>=hall.min.z && target.z<=hall.max.z
            : id==='public-parking'
            ? playerPose.position.y < PUBLIC_PARKING.height-.45
              && target.x>=deck.min.x-.7 && target.x<=deck.max.x+.7
              && target.z>=deck.min.z-.8 && target.z<=deck.max.z+.7
            : skylineUpperOccludes(id,cameraPlacement.position,target);
          if(hidden===hiddenSkylineUpper.has(id))continue;
          if(hidden) hiddenSkylineUpper.add(id); else hiddenSkylineUpper.delete(id);
          for(const mesh of group)mesh.visible=!hidden;
          changed=true;
        }
        if(changed)shadows?.invalidate();
      }
      // The sun window follows the camera it shades, before the pass it feeds.
      combatArt?.update(gait.weaponVisuals, playerPose && walkerVisible && !gait.transfer && !gait.swimming && gait.weapon
        ? {position:playerPose.position,yaw:gait.yaw,slot:gait.weapon} : undefined);
      const shadowStart = trace && shadows && renderer.shadowMap.enabled ? performance.now() : undefined;
      if (shadows && renderer.shadowMap.enabled) {
        const refresh = shadows.fit(groundViewBounds(), sample?.direction, cycleMilliseconds);
        if (trace && refresh) trace.shadowRefresh(refresh);
      } else if (sample) {
        sun.target.position.set(0, 0, 0);
        sun.position.set(sample.direction.x, sample.direction.y, sample.direction.z).multiplyScalar(35);
      }
      if (shadowStart !== undefined) trace?.cpu('shadow-fit', shadowStart);
      nightLights?.update(cameraPlacement.target,gait.seconds);
      windFarm?.update(gait.seconds, sample?.nightFactor ?? 0, qualityTier,
        cameraPlacement.target);
      quarry?.update(gait.seconds, sample?.nightFactor ?? 0, qualityTier,
        cameraPlacement.target);
      coastGuard?.update(gait.seconds, sample?.nightFactor ?? 0, qualityTier,
        cameraPlacement.target);
      if (water && sample) {
        water.update(sample, gait.seconds, qualityTier, precipitation, reducedMotion?.matches ?? false);
        coastalSky?.update(sample, precipitation);
      }
      {
        // F131: bubble only for a visible walker on foot; seated, transfer
        // and wireframe view keep it off (override replaces the mask anyway).
        const active = Boolean(playerPose) && walkerVisible && !gait.transfer && !gait.riding
          && !wireframeView.snapshot().enabled && !overviewMesh;
        const chest = playerPose ? { x: playerPose.position.x, y: playerPose.position.y + .35, z: playerPose.position.z } : cameraPlacement.target;
        camera.updateMatrixWorld();
        occlusionBubble.update(cameraPlacement.position, playerPose?.position ?? chest,
          projectBubblePoint(camera, chest),
          camera.aspect, gait.seconds, active);
      }
      const render = upscaleDrive && driveUpscaling && !wireframeView.snapshot().enabled ? driveUpscaling.render : renderDirect;
      const ssr = reflectionsActive();
      if (trace) {
        const submissionStart = performance.now();
        if (rainReflections && gpuTiming.available) trace.setGpuDiagnostics(gpuTiming.diagnostics);
        // SSR path included: beauty pass is the main pass, SSR/composite
        // passes land in postProcessMs and passDrawCalls.other.
        measureRender(renderer, scene, trace, backend === 'webgl2', () => {
          const sink = trace.gpuSink();
          if (glTiming && sink && !ssr) glTiming.render(renderMs => sink({ renderMs, mainMs: null, shadowPassMs: null }),
            render, available => trace.setGpuDiagnostics({
              available, reason: available ? 'available' : 'timer-extension-missing-or-context-lost',
              adapter: null, features: [], timestampQuery: false,
            }), trace.generation());
          else gpuTiming.render(scene, ssr ? () => rainReflections!.render() : render,
            () => sink, ssr || options.benchmarkUpscaling);
        }, finishes?.terrainMaterial, surfaceMaterial);
        trace.cpu('render-submission', submissionStart);
      } else if (ssr) {
        rainReflections!.render();
      } else {
        glTiming?.idle();
        render();
      }
      frames += 1;
    };
    renderFrame();
    finishWarmupSetup();
    const editorViewport: EditorViewport | undefined = options.editorExtent ? {
      setCamera(position, target) {
        cameraPlacement = { position: { ...position }, target: { ...target } };
        followTargetY = target.y;
        camera.position.set(position.x, position.y, position.z);
        camera.lookAt(target.x, target.y, target.z);
        // The raised editor camera is far from all editable surfaces. A tighter
        // near plane preserves depth precision for thin road/marking overlays.
        camera.near=Math.max(.1,camera.position.distanceTo(new Vector3(target.x,target.y,target.z))/256);
        camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
      },
      mount(object) { if (!disposed) { terrainGroup.add(object); shadows?.invalidate(); } },
      invalidate() { shadows?.invalidate(); },
      project(point) {
        if (disposed) return null;
        camera.updateMatrixWorld(true);
        const ndc = new Vector3(point.x,point.y,point.z).project(camera);
        if (!Number.isFinite(ndc.x+ndc.y+ndc.z)||Math.abs(ndc.x)>1||Math.abs(ndc.y)>1||Math.abs(ndc.z)>1) return null;
        return {x:(ndc.x+1)*.5,y:(1-ndc.y)*.5};
      },
      pick(clientX, clientY, objects) {
        const rect = renderer.domElement.getBoundingClientRect();
        if (disposed || !rect.width || !rect.height || clientX < rect.left || clientX > rect.right
          || clientY < rect.top || clientY > rect.bottom) return null;
        // Switching toolbars can resize the canvas before ResizeObserver
        // runs. Pick using the current projection, not the previous aspect.
        resize();
        const ray = new Raycaster();
        camera.updateMatrixWorld(true);
        ray.setFromCamera(new Vector2((clientX-rect.left)/rect.width*2-1, 1-(clientY-rect.top)/rect.height*2), camera);
        const roots = objects ? [...objects] : [...terrain.keys()];
        for (const root of roots) root.updateWorldMatrix(true, true);
        const hit = ray.intersectObjects(roots.filter(root => root.visible), true)[0];
        return hit ? { point: { x: hit.point.x, y: hit.point.y, z: hit.point.z }, object: hit.object, distance:hit.distance } : null;
      },
    } : undefined;
    return {
      ...(editorViewport ? { editorViewport } : {}),
      setDeliveryMarker: point=>deliveryMarker?.update(point),
      setPoiSigns: signs=>poiSigns?.update(signs),
      updateGoldenPalms: (seconds, focus, collected)=>goldenPalmArt?.update(seconds, focus, collected),
      addMarketArt: source => createMarketArt(scene,source),
      setPoliceVisuals: art=>policeArt?.update(art),
      setEmergencyLights: (pose, seconds)=>emergencyLights?.update(pose, seconds),
      setTrafficSignals: heads=>signalArt?.update(heads),
      backend, renderFrame, dispose: () => { glTiming?.dispose(); gpuTiming.dispose(); return dispose(); }, setDebugVisibility, setVehicleHitboxes, setTrafficArrows,
      setOceanStyle,
      setRasterCoast(data){rasterCoast?.update(data);},
      prepareInitialMaterials: () => !options.legacyMaterialPreparation
        ? materialWarmup?.prepare('initial-world', scene) ?? Promise.resolve() : Promise.resolve(),
      gpuTimingAvailable: gpuTiming.available,
      gpuTimingDiagnostics: backend === 'webgl2'
          ? { available: false, reason: 'not-checked' as const, adapter: null, features: [], timestampQuery: false }
          : gpuTiming.diagnostics,
      setBenchmarkRenderScale(scale, upscaling = false) {
        upscaleDrive = upscaling && driveUpscaling !== undefined;
        if (upscaleDrive) driveUpscaling?.setSourceScale(scale);
        benchmarkRenderScale = upscaleDrive ? 1 : scale;
        resize();
      },
      benchmarkSourceSize: () => upscaleDrive && driveUpscaling ? driveUpscaling.sourceSize()
        : { width: renderer.domElement.width, height: renderer.domElement.height },
      getRenderCounts: () => ({ triangles: wireframeCounts?.triangles ?? renderer.info.render.triangles,
        drawCalls: wireframeCounts?.drawCalls ?? renderer.info.render.drawCalls,
        cssWidth: width, cssHeight: height, pixelRatio, shadows: renderer.shadowMap.enabled, zoomPercent: Math.round(camera.zoom * 100),
        counters: { programs: renderer.info.memory.programs, geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures, attributes: renderer.info.memory.attributes,
          uniformBuffers: renderer.info.memory.uniformBuffers, gpuBytes: renderer.info.memory.total } }),
      setRainStyle(revised) { revisedRain = revised; },
      rainShelterAt(point) { return revisedRain && (rainCover?.heightAt(point.x,point.z) ?? 0) > point.y + .4; },
      updateWeather(weather, conditions, focus, seconds, surfaceWater) {
        if (disposed) return;
        precipitation = weather.precipitation;
        tracks?.setWeather(weather.precipitation, sample?.nightFactor ?? 0);
        rainCover?.update(focus, revisedRain && (weather.precipitation > .01 || weather.asphaltWetness > .01 || surfaceWater.opacity > 0));
        finishes?.setWetness(weather.asphaltWetness);
        puddles?.update(surfaceWater, focus, seconds, qualityTier, reducedMotion?.matches ?? false, revisedRain ? weather.precipitation : 0);
        rainSky?.setFog(conditions.fog);
        rain?.update(focus, seconds, weather.precipitation, qualityTier, revisedRain ? rainCover?.heightAt : undefined);
        atmosphere?.update(conditions, focus, qualityTier, sample?.nightFactor ?? 0, reducedMotion?.matches ?? false);
      },
      updateDayNight(milliseconds) {
        if (!cycle || disposed) return;
        cycleMilliseconds = milliseconds;
        cycleStart ??= milliseconds;
        if (cycle.running) applyDayNight(sampleDayNight(cycle.offset + (milliseconds - cycleStart) / 1000));
        return sample?.phase;
      },
      setDayNightOffset(offsetSeconds) {
        if (!cycle || disposed) return;
        cycle = { ...cycle, offset: offsetSeconds };
        cycleStart = cycleMilliseconds;
        if (cycle.running) applyDayNight(sampleDayNight(offsetSeconds));
      },
      vehicleHitboxesEnabled: () => hitboxLayer !== undefined, setCameraTarget: follow,
      setCameraZoom(percent) {
        if (!Number.isFinite(percent) || percent < 70 || percent > CLOSE_CAMERA_ZOOM) throw new Error('Invalid camera zoom.');
        if (camera.zoom !== percent / 100) {
          camera.zoom = percent / 100;
          camera.updateProjectionMatrix();
        }
      },
      shadowsEnabled: () => Boolean(shadows) && renderer.shadowMap.enabled,
      getShadowCasterBounds: view => shadows && renderer.shadowMap.enabled
        ? shadowCasterBounds(view, sample?.direction ?? lighting.direction) : null,
      setPuddleReflections(enabled) { puddleReflectionsEnabled = enabled; },
      setWireframeView(enabled) {
        wireframeView.setEnabled(enabled);
        // Inspection view always casts real shadows, whatever the quality tier;
        // leaving it restores the tier's own shadow setting.
        renderer.shadowMap.enabled = Boolean(shadows)
          && (enabled || QUALITY_SETTINGS[qualityTier].shadows);
        shadows?.invalidate(true);
      },
      setQualityTier(tier) {
        if (disposed || tier === qualityTier) return;
        qualityTier = tier;
        scene.backgroundNode = oceanStyle && tier !== 'low' ? coastalSky?.background ?? null : null;
        finishes?.setGroundTier(tier);
        nightLights?.setQualityTier(tier);
        tracks?.setQualityTier(tier);
        scenery?.setOptionalVisible(QUALITY_SETTINGS[tier].optionalDetails);
        // The renderer rebuilds affected pipelines from its per-draw cache key.
        renderer.shadowMap.enabled = Boolean(shadows)
          && (wireframeView.snapshot().enabled || QUALITY_SETTINGS[tier].shadows);
        shadows?.invalidate(true);
        resize();
      },
      ...(wildlifeLayer?.prepare ? { prepareWildlife: wildlifeLayer.prepare } : {}),
      addWildlife(site, mode) {
        if (!wildlifeLayer || disposed) throw Error('Wildlife layer unavailable.');
        return wildlifeLayer.add(site, mode);
      },
      wildlifeArt:()=>wildlifeLayer?.snapshot()??{models:{},rigs:[],statics:{actors:0,pools:0,instances:0,drawCalls:0}},
      addDecorations(placements) {
        return scenery?.addTile(placements, noFallbacks) ?? { dispose() {} };
      },
      addFixtureBoxes(boxes,catalogArt=[]) {
        if (disposed) throw Error('Fixture art unavailable.');
        const groups = new Map<string, FixtureBox[]>();
        const catalogVisual=mountCatalogBoxArt(terrainGroup,catalogArt,true);
        for (const box of remainingFixtureBoxes(boxes,catalogArt)) {
          const key = box.color + ':' + (box.opacity ?? 1);
          const list = groups.get(key);
          if (list) list.push(box);
          else groups.set(key, [box]);
        }
        const transform = new Object3D();
        const glazing: MeshBasicMaterial[] = [];
        const meshes = [...groups.values()].map(instances => {
          const { color, opacity } = instances[0]!;
          const glass = opacity !== undefined;
          const material = glass ? new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false }) : boxMaterial(color);
          if (material instanceof MeshBasicMaterial) glazing.push(material);
          const mesh = new InstancedMesh(obstacleGeometry, material, instances.length);
          for (const [i, { position, halfExtents }] of instances.entries()) {
            transform.position.copy(position);
            transform.scale.set(halfExtents.x * 2, halfExtents.y * 2, halfExtents.z * 2);
            transform.updateMatrix();
            mesh.setMatrixAt(i, transform.matrix);
          }
          mesh.computeBoundingSphere();
          mesh.castShadow = mesh.receiveShadow = !glass;
          terrainGroup.add(mesh);
          return mesh;
        });
        shadows?.invalidate();
        let removed = false;
        const handle = { dispose() {
          if (removed) return;
          removed = true;
          for (const mesh of meshes) { mesh.removeFromParent(); mesh.dispose(); }
          for (const material of glazing) material.dispose();
          catalogVisual.dispose();
          vehicleHandles.delete(handle);
          shadows?.invalidate();
        } };
        vehicleHandles.add(handle);
        return handle;
      },
      addBeachFixtures(boxes,umbrellas) {
        if (disposed) throw Error('Beach fixtures unavailable.');
        const art=mountBeachFixtures(terrainGroup,boxes,umbrellas,beachCatalog);
        shadows?.invalidate();
        let removed=false;
        const handle={ dispose() {
          if (removed) return;
          removed=true;
          art.dispose();
          shadows?.invalidate();
          vehicleHandles.delete(handle);
        } };
        vehicleHandles.add(handle);
        return handle;
      },
      addLineFishing: () => createLineFishing(terrainGroup),
      addAnglerArt: () => createAnglerArt(terrainGroup),
      addOrangeArt: () => createOrangeArt(terrainGroup),
      addResident(id, uniform) {
        if(!options.residents||!residentLayer||disposed)throw Error('Resident art unavailable.');
        return residentLayer.add(id,false,uniform);
      },
      residentArt:()=>residentLayer?.snapshot()??{state:'unrequested',near:0,far:0,rigs:0,fallbacks:0},
      addProp(definition) {
        if(disposed || !options.vegetationAssets) throw new Error('Prop assets unavailable.');
        const visual = createPropVisual(scene, options.vegetationAssets, definition, sharedPropArt);
        const handle = { ...visual, dispose() {
          vehicleHandles.delete(handle);
          visual.dispose();
        } };
        vehicleHandles.add(handle);
        return handle;
      },
      addHazardLamps(placement, size) {
        if (disposed) throw Error('Hazard lamp art unavailable.');
        const group = new Group();
        group.position.set(...placement.position);
        group.rotation.y = placement.yaw;
        const glass = new BoxGeometry(.22, .095, .15);
        const amber = new MeshBasicMaterial({ color: '#ffac28' });
        for (const end of [-1, 1]) for (const side of [-1, 1]) {
          const lamp = new Mesh(glass, amber);
          lamp.position.set(side * size[0] * .38, size[1] * .49, end * size[2] * .485);
          group.add(lamp);
        }
        group.visible = false;
        terrainGroup.add(group);
        let removed = false;
        const handle = { showHazards(on: boolean) { if (!removed) group.visible = on; }, dispose() {
          if (removed) return;
          removed = true;
          group.removeFromParent();
          glass.dispose(); amber.dispose();
          vehicleHandles.delete(handle);
        } };
        vehicleHandles.add(handle);
        return handle;
      },
      addVehicle(placement, size, marker) {
        if (disposed || !scenery) throw new Error('Vehicle scenery unavailable.');
        const geometry = new BoxGeometry(size[0], size[1], size[2]);
        geometry.translate(0, size[1] / 2, 0);
        geometry.rotateY(placement.yaw);
        geometry.translate(...placement.position);
        const material = new MeshStandardMaterial({ color: '#f0d7b2', roughness: .9 });
        const fallback = new Mesh(geometry, material);
        fallback.userData.traceSubjectId = `vehicle-fallback:${placement.id}`;
        fallback.castShadow = fallback.receiveShadow = true;
        terrainGroup.add(fallback);
        const sign = marker === 'taxi' ? new Mesh(new BoxGeometry(.76,.28,.44),
          new MeshBasicMaterial({ color: '#ffd642' })) : null;
        if (sign) {
          sign.position.set(placement.position[0],placement.position[1] + size[1] + .1,placement.position[2]);
          sign.rotation.y = placement.yaw;
          terrainGroup.add(sign);
          taxiRoofSigns.set(placement.id, { sign, height: size[1] + .1 });
        }
        nightLights?.registerVehicle(placement.id, placement.model, size, placement.position, placement.yaw);
        const art = scenery.addTile([{ ...placement, movable: true }], new Map([[placement.id, fallback]]));
        let removed = false;
        const handle = { dispose() {
          if (removed) return;
          removed = true;
          art.dispose();
          nightLights?.unregisterVehicle(placement.id);
          fallback.removeFromParent();
          if (sign) {
            sign.removeFromParent();
            sign.geometry.dispose();
            sign.material.dispose();
            taxiRoofSigns.delete(placement.id);
          }
          geometry.dispose();
          material.dispose();
          vehicleHandles.delete(handle);
        } };
        vehicleHandles.add(handle);
        return handle;
      },
      getVehicleArtPose(id){return scenery?.vehicleArtPose(id)??null;},
      moveVehicle(id, position, yaw, spin, lean, pitch) {
        if (disposed) return;
        scenery?.moveVehicle(id, { position, yaw, ...(lean === undefined ? {} : { lean }),
          ...(pitch === undefined ? {} : { pitch }), ...(spin === undefined ? {} : { spin }) });
        nightLights?.moveVehicle(id, position, yaw);
        const roof = taxiRoofSigns.get(id);
        if (roof) {
          roof.sign.position.set(position[0],position[1] + roof.height,position[2]);
          roof.sign.rotation.y = yaw;
        }
      },
      hideVehicle(id) { scenery?.hideVehicle(id); nightLights?.setVehicleState(id, { on: false }); shadows?.invalidate(); },
      setVehicleNightState(id, state) { nightLights?.setVehicleState(id, state); },
      updateStreetLight(id, position, on, headOffset) { nightLights?.setLampSite(id, position, on, headOffset); },
      removeStreetLight(id) { nightLights?.removeLampSite(id); },
      paintVehicle(id, color) { scenery?.paintVehicle(id, color); shadows?.invalidate(); },
      setVehicleDamage: vehicleDamage.update,
      setJetSpray: (pose, dt) => jetSpray?.update(pose, dt),
      updateTracks: (feed: TrackFeed, dt: number) => tracks?.update(feed, dt),
      trackSnapshot: () => tracks?.snapshot(),
      traceFeatureState: () => ({ wireframe: wireframeView.snapshot().enabled,
        bubble: occlusionBubble.snapshot(),
        tracks: tracks ? (() => { const t = tracks.snapshot();
          return { tier: t.tier, feetSpawned: t.feetSpawned, tyresSpawned: t.tyresSpawned }; })() : null,
        ssr: reflectionsActive() ? 'active' as const
          : puddleReflectionsEnabled && rainReflections ? 'idle' as const : 'off' as const }),
      setPortsideSmoke: (seconds, point, phase) => portsideSmoke?.update(seconds, point, phase),
      setAmbientDetails(placements) {
        if (!ambient || disposed) return;
        const resident = new Set(placements.map(p => p.id));
        for (const [id, handle] of ambientHandles) {
          if (resident.has(id)) continue;
          handle.dispose();
          ambientHandles.delete(id);
        }
        for (const placement of placements) {
          if (!ambientHandles.has(placement.id)) {
            ambientHandles.set(placement.id, ambient.addTile([placement], noFallbacks));
          }
        }
      },
      addIslandTile(tileId, data, plantings = [], placements = []) {
        if (disposed) throw new Error('Main scene disposed.');
        const mesh = createSurface(data);
        mesh.userData.traceSubjectId = `terrain:${tileId}`;
        if (rainCover && data.rainCover !== false) rainCover.add(tileId, [data.positions,
          ...(data.fuelCanopy ? [data.fuelCanopy.positions] : []),
          ...(data.skylineUpper ?? []).map(part=>part.positions),
          ...(data.fallbacks ?? []).filter(part=>!part.id.startsWith('parked:')).map(part=>part.positions)]);
        shadows?.invalidate();
        // Authored walls, roofs and rails live in the tile mesh and shade their own ground.
        mesh.castShadow = true;
        let collider = data.collider;
        if (data.vehicleBarrier) {
          const base = collider?.vertices.length ?? 0;
          const vertices = new Float32Array(base + data.vehicleBarrier.vertices.length);
          if (collider) vertices.set(collider.vertices);
          vertices.set(data.vehicleBarrier.vertices, base);
          const count = collider?.indices.length ?? 0;
          const indices = new Uint32Array(count + data.vehicleBarrier.indices.length);
          if (collider) indices.set(collider.indices);
          indices.set(data.vehicleBarrier.indices.map(i => i + base / 3), count);
          collider = {vertices, indices};
        }
        terrain.set(mesh, collider);
        if (data.positions.length) terrainGroup.add(mesh);
        const plants = vegetation?.addTile(tileId, plantings);
        const pieces = new Map<string, Mesh>();
        for (const fallback of data.fallbacks ?? []) {
          if (!fallback.positions.length) continue;
          const part = createSurface(fallback);
          part.userData.traceSubjectId = `scenery-fallback:${fallback.id}`;
          part.castShadow = true;
          pieces.set(fallback.id, part);
          terrainGroup.add(part);
          fallbackMeshes.add(part);
        }
        const canopy = data.fuelCanopy ? createSurface(data.fuelCanopy) : undefined;
        if (canopy) {
          canopy.userData.traceSubjectId = 'fuel-station:roof';
          fuelCanopyMeshes.set(canopy, canopy.material);
          updateFuelCanopy(canopy, canopy.material);
          terrainGroup.add(canopy);
        }
        const upper=(data.skylineUpper??[]).map(part=>{
          const mesh=createSurface(part);
          mesh.userData.traceSubjectId=`skyline-upper:${part.id}`;
          mesh.castShadow=true;
          mesh.visible=!hiddenSkylineUpper.has(part.id);
          terrainGroup.add(mesh);
          const group=skylineUpperMeshes.get(part.id)??new Set<Mesh>();
          group.add(mesh);
          skylineUpperMeshes.set(part.id,group);
          return {id:part.id,mesh,group};
        });
        const staticTile = scenery?.addTile(placements, pieces);
        if (data.lighthouse) nightLights?.setLighthouseResident(true);
        if (data.airport) nightLights?.setAirportResident(true);
        if (collisionLayer && collider) {
          const line = meshOutline(collider, collisionLayer.material);
          collisionLayer.tiles.set(mesh, line);
          collisionLayer.group.add(line);
        }
        let removed = false;
        return { hideFallback(id) { const piece = pieces.get(id); if (piece) piece.visible = false; }, dispose() {
          if (removed) return;
          removed = true;
          rainCover?.remove(tileId);
          const line = collisionLayer?.tiles.get(mesh);
          line?.removeFromParent();
          line?.geometry.dispose();
          collisionLayer?.tiles.delete(mesh);
          mesh.removeFromParent();
          mesh.geometry.dispose();
          terrain.delete(mesh);
          shadows?.invalidate();
          plants?.dispose();
          staticTile?.dispose();
          if (data.lighthouse) nightLights?.setLighthouseResident(false);
          if (data.airport) nightLights?.setAirportResident(false);
          for(const {id,mesh:part,group} of upper){
            group.delete(part);
            part.removeFromParent();
            part.geometry.dispose();
            if(!group.size){
              skylineUpperMeshes.delete(id);
              hiddenSkylineUpper.delete(id);
            }
          }
          if (canopy && fuelCanopyMeshes.delete(canopy)) {
            canopy.removeFromParent();
            canopy.geometry.dispose();
            if (!fuelCanopyMeshes.size) fuelCanopyTranslucent = false;
          }
          for (const part of pieces.values()) {
            part.removeFromParent();
            part.geometry.dispose();
            fallbackMeshes.delete(part);
          }
        } };
      },
      getGroundViewBounds: groundViewBounds,
      pickGround(clientX,clientY){
        const bounds=renderer.domElement.getBoundingClientRect();
        if(disposed||bounds.width<=0||bounds.height<=0||clientX<bounds.left||clientX>bounds.right
          ||clientY<bounds.top||clientY>bounds.bottom)return null;
        camera.updateMatrixWorld();
        const ray=new Vector3((clientX-bounds.left)/bounds.width*2-1,1-(clientY-bounds.top)/bounds.height*2,0)
          .unproject(camera).sub(camera.position).normalize();
        if(!Number.isFinite(ray.y)||ray.y>=-.01)return null;
        const cast=camera.position.clone().addScaledVector(ray,-camera.position.y/ray.y);
        return {x:cast.x,z:cast.z};
      },
      getGroundDirections: () => ({ right: { ...groundDirections.right }, up: { ...groundDirections.up } }),
      getSnapshot: () => ({ backend, frames, width, height, pixelRatio, qualityTier, wireframe: wireframeView.snapshot().enabled, occlusionBubble: occlusionBubble.snapshot(),
        gpuBytes: renderer.info.memory.total, signalArt: signalArt?.snapshot() ?? null, materialTextureBytes: disposed ? 0 : finishes?.textureBytes ?? 0,
        shadows: disposed || !shadows ? shadowless : shadows.snapshot(),
        finishedModels: finishes?.upgradedModels() ?? [], disposed, terrainTiles: terrain.size,
        playerArt: { state: disposed ? 'disposed' : playerRig?.state() ?? 'unrequested',
          motion: playerMotion, yaw: playerYaw, swimming: playerSwimming, visible: playerVisible && !disposed, reaction: playerReaction, benchPose: playerBenchPose,
          transfer: disposed ? null : playerTransfer },
        vegetation: vegetation?.snapshot() ?? emptyVegetationSnapshot,
        scenery: scenery?.snapshot() ?? emptyScenerySnapshot,
        ambient: ambient?.snapshot() ?? emptyScenerySnapshot,
        vehicleDamage: vehicleDamage.snapshot(),
        groundTrackCounts: tracks?.counters() ?? null,
        triangles: disposed ? 0 : renderer.info.render.triangles,
        drawCalls: disposed ? 0 : renderer.info.render.drawCalls,
        rainStreaks: rain?.count() ?? 0,
        rainStyle: revisedRain ? 'revised' : 'original',
        ...(options.fastRainReflections && puddleReflectionsEnabled ? { rainReflections: disposed || !rainReflections ? 'fallback' : reflectionsActive() ? 'active' : 'idle' } : {}),
        ...(puddles && !disposed ? { rainPuddles: puddles.snapshot() } : {}),
        ...(atmosphere ? { atmosphere: atmosphere.snapshot() } : {}),
        ...(water ? { water: water.snapshot() } : {}),
        ...(finishes ? { ground: finishes.groundSnapshot() } : {}),
        trafficArrowTriangles: (trafficArrows?.geometry.getAttribute('position').count ?? 0) / 3,
        collisionVisuals: collisionLayer?.group.children.length ?? 0,
        hitboxVisuals: hitboxLayer ? hitboxLayer.lines.filter(line => line.parent?.visible).length + hitboxLayer.vehicles.size : 0,
        vehicleHitboxes: Object.fromEntries([...hitboxLayer?.vehicles ?? []].map(([id, entry]) =>
          [id, entry.mesh ? 'mesh' : 'box'] as const)),
        lighting: sample ? { mode: 'cycle', phase: sample.phase, transition: sample.transition,
          elevationDegrees: Math.asin(sample.direction.y) * 180 / Math.PI,
          direction: { ...sample.direction }, shadowStrength: sample.shadowStrength }
          : { ...lighting, direction: { ...lighting.direction } },
        ...(workshopRoof ? { workshopRoofVisible: workshopRoof.visible } : {}),
        ...(nightLights?.lighthouseSnapshot() ? { lighthouseBeam:nightLights.lighthouseSnapshot() } : {}),
        ...(nightLights?.airportSnapshot() ? { airportLights:nightLights.airportSnapshot() } : {}),
        ...(windFarm ? { windFarm: windFarm.snapshot() } : {}),
        ...(quarry ? { quarry: quarry.snapshot() } : {}),
        ...(coastGuard ? { coastGuard: coastGuard.snapshot() } : {}),
        ...(fuelCanopyMeshes.size ? { fuelCanopyTranslucent } : {}),
        ...(skylineUpperMeshes.size ? {
          skylineCrownHidden:hiddenSkylineUpper.has('marlin-tower'),skylineHiddenUpper:[...hiddenSkylineUpper],
        } : {}),
        groundBoundsQueries: boundsReader.snapshot(),
        vehicleDamageWork: vehicleDamage.diagnostics(),
        camera: { fov: camera.fov, zoomPercent: Math.round(camera.zoom * 100), aspect: camera.aspect, position: { ...cameraPlacement.position },
          target: { ...cameraPlacement.target }, rotation: camera.quaternion.toArray(), yaw: cameraYaw } }),
    };
  } catch (error: unknown) { await dispose(); throw error; }
}

export interface BackendSmokeResult {
  readonly backend: 'webgpu' | 'webgl2';
  readonly drawCalls: number;
  readonly pixel: readonly number[];
}

/** R024/R061: one disposable diagnostic frame in the main page, not a game loop. */
export async function smokeRenderingBackend(forceWebGL: boolean): Promise<BackendSmokeResult> {
  const renderer = new WebGPURenderer({ forceWebGL, antialias: false });
  renderer.info.autoReset = false;
  const geometry = new PlaneGeometry(2, 2);
  const material = new MeshBasicMaterial({ color: 0xff0000 });
  const target = new RenderTarget(4, 4, { type: UnsignedByteType });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 1;
  scene.add(new Mesh(geometry, material));
  let initialized = false;
  try {
    await renderer.init();
    initialized = true;
    renderer.setSize(4, 4);
    renderer.setRenderTarget(target);
    await renderer.renderAsync(scene, camera);
    const pixel = await renderer.readRenderTargetPixelsAsync(target, 2, 2, 1, 1);
    const backend = renderer.backend instanceof WebGPUBackend ? 'webgpu'
      : renderer.backend instanceof WebGLBackend ? 'webgl2' : undefined;
    if (!backend) throw new Error('Unexpected renderer backend.');
    return { backend, drawCalls: renderer.info.render.drawCalls, pixel: Array.from(pixel) };
  } finally {
    scene.clear();
    geometry.dispose();
    material.dispose();
    target.dispose();
    // Three.js dispose() rethrows a rejected init promise. Dispose its backend directly
    // on that path so a failed capability probe also releases partial resources.
    if (initialized) await renderer.dispose();
    else {
      // @types/three 0.187.0 omits the implemented backend disposal method.
      const backend = renderer.backend as typeof renderer.backend & { dispose(): Promise<void> };
      try { await backend.dispose(); }
      catch { /* Failed init can leave Three.js disposal internals unset; retain the init error. */ }
    }
    renderer.domElement.remove();
  }
}
