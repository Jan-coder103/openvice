import { facadeMesh, originalDetailMesh } from './city-authored-art.ts';
import './editor.css';
import type { AssetRegistry } from '../assets/index.ts';
import { createEditorCatalog } from '../assets/catalog.ts';
import type { QualityTier } from '../quality/index.ts';
import { createFixedStepClock, PHYSICS_STEP_SECONDS, startFrameLoop } from '../core/index.ts';
import type { PhysicsPose } from '../core/index.ts';
import { createKeyboardInput } from '../input/index.ts';
import { movementAxes } from '../input/movement.ts';
import { createPhysicsSimulation } from '../physics/index.ts';
import type { PhysicsBody } from '../physics/index.ts';
import { PLAYER_HALF_EXTENTS, createWalkingController } from '../player/index.ts';
import { createMainScene } from '../rendering/index.ts';
import { createTouchControls } from '../ui/touch-controls.ts';
import { initialDrivingState, stepDriving } from '../vehicles/driving.ts';
import type { CityDocument, Placement } from './city.ts';
import { CITY_TILE_CELLS, tileKey } from './city.ts';
import { compileChunk } from './city-compiler.ts';
import { buildCityCoast } from './city-coast.ts';
import { cityChunkSurface, cityGround, cityOverview, cityWater } from './city-view-data.ts';
import { buildCityRoadMesh } from './city-road-mesh.ts';
import { cityLaneGraph, joinedRoadView, roadDeckY, roadRoute } from './city-road-network.ts';
import { project, roadHalf } from './city-road-profiles.ts';
import { objectEntry } from './city-objects.ts';
import { cityPlacementPose, cityPlayPlacements, cityPlacementCollider, combineCityColliders } from './city-placement-art.ts';
import { createCityTraffic, playPlacementKind, validateCitySpawn } from './city-traffic.ts';
import type { CityTraffic } from './city-traffic.ts';
import { CUSTOM_CAR_GROUPS, CUSTOM_GROUND_GROUPS } from './traffic.ts';
import type { Point } from '../world/island.ts';
import { getPlantTrunks } from '../world/vegetation.ts';
import { createCityLotDressing, cityLotTileMesh, appendLotMesh, cityLotSurfaceAt } from './city-lot-dressing.ts';
import { cityLegacyPlants } from './legacy-plants.ts';
import { createDebugOverlay } from '../debug/index.ts';
import { buildArrowGeometry } from '../debug/traffic-arrows.ts';
import type { ArrowPath } from '../debug/traffic-arrows.ts';

/**
 * F139 integrated Custom Map play. Runs on a snapshot of the draft with the
 * same compiled chunks, road mesh, catalog GLBs and collision triangles the
 * editor shows; main-game walking/driving/input systems are reused, while
 * economy, quests and the authored save are never touched. Test-player
 * state lives only in this session and is discarded on return, so the
 * editor document and its exact undo history survive the round trip.
 * Residency is bounded: 5x5 detail tiles, all placements overlapping the resident neighborhood, at most 16 drivable bodies and 8 traffic cars.
 */
const dt = PHYSICS_STEP_SECONDS;
const yawOf = (pose: PhysicsPose) => 2 * Math.atan2(pose.rotation.y, pose.rotation.w);
const TRAFFIC_MODELS = [
  { model: 'family-minivan-924de0', size: [2.415, 1.84, 5] },
  { model: 'suburban-pickup-truck-d15ea2', size: [2, 1.9, 5.6] },
  { model: 'boxy-delivery-van-a3ceae', size: [2.08, 2.9, 6] },
] as const;

type Options = {
  host: HTMLElement; assets: AssetRegistry; doc: CityDocument;
  forceWebGL: boolean; inspect: boolean; touch: boolean; quality: QualityTier;
  exit(): void; onError(error: unknown): void;
};

export async function playCity(options: Options) {
  const { host, assets, doc, forceWebGL, inspect, touch, quality, exit, onError } = options;
  const catalog = createEditorCatalog(assets);
  const legacyPlants=cityLegacyPlants(doc,catalog),lotDressing=createCityLotDressing(doc,catalog);
  const spawnCheck = validateCitySpawn(doc, catalog);
  if (!spawnCheck.ok) throw Error(spawnCheck.error);
  const spawn = { ...spawnCheck.point, y: spawnCheck.y + PLAYER_HALF_EXTENTS.y + .04 };
  const joined = joinedRoadView(doc);
  const routes = joined.roadEdges.flatMap(edge => {
    const route = roadRoute(edge);
    return route ? [route] : [];
  });
  /** Highest drivable/walkable surface: terrain or a road/bridge deck. */
  const surfaceY = (p: Point): number | null => {
    const ground = cityGround(doc, p);
    let y = ground.surface === 'water' ? null : ground.y;
    for (const route of routes) {
      const hit = project(route.points, p);
      if (hit && hit.d <= roadHalf(route.profile))
        y = Math.max(y ?? -Infinity, roadDeckY(doc, route, hit.s, p));
    }
    return y;
  };

  const scene = await createMainScene(host, {
    forceWebGL, onError, rasterCoast:buildCityCoast(doc), player: { position: spawn, halfExtents: PLAYER_HALF_EXTENTS },
    vegetationAssets: assets, staticScenery: true, cityCatalogScenery: true, dayNight: { offset: 180, running: false },
  });
  const physics = createPhysicsSimulation(dt);
  const cleanups: (() => void)[] = [];
  let disposed = false;
  async function dispose() {
    if (disposed) return;
    disposed = true;
    try {
      const errors: unknown[] = [];
      for (const remove of cleanups.splice(0).reverse())
        try { remove(); } catch (error) { errors.push(error); }
      if (errors.length) throw new AggregateError(errors, 'City play cleanup failed.');
    } finally {
      try { physics.dispose(); } finally { await scene.dispose(); }
    }
  }
  try {
    const water = scene.addIslandTile('city-play-water', cityWater(doc));
    cleanups.push(water.dispose);
    const tileSpan = CITY_TILE_CELLS * doc.cellSize, half = doc.extent / 2;
    const detail = new Map<string, { dispose(): void; body: PhysicsBody | null }>();
    let overview: { dispose(): void } | undefined;
    let roadArt: { dispose(): void } | undefined, roadBody: PhysicsBody | null = null, roadKey = '';
    const siteArts=new Map<string,{art:{dispose():void};mesh:ReturnType<typeof facadeMesh>|ReturnType<typeof originalDetailMesh>}>();
    const modelArts=new Map<string,{signature:string;handle:{dispose():void}}>();
    let objectBody: PhysicsBody | null = null, objectKey = '',residentPlacementCount=0;
    type Drive = {
      id: string; placement: Placement; body: PhysicsBody; art: { dispose(): void };
      halfY: number; width: number; length: number;
      motor: ReturnType<typeof initialDrivingState>;
    };
    const drives = new Map<string, Drive>();
    let driving: Drive | undefined;

    const placementPose=(p:Placement)=>cityPlacementPose(doc,catalog,p);

    function refreshResidency(center: Point) {
      const ctx = Math.floor((center.x + half) / tileSpan), ctz = Math.floor((center.z + half) / tileSpan);
      const wanted = new Set<string>();
      for (let tz = ctz - 2; tz <= ctz + 2; tz++) for (let tx = ctx - 2; tx <= ctx + 2; tx++) {
        if (tx < 0 || tz < 0 || tx * tileSpan >= doc.extent || tz * tileSpan >= doc.extent) continue;
        wanted.add(tileKey(tx, tz));
      }
      let changed = false;
      for (const [key, item] of detail) if (!wanted.has(key)) {
        item.dispose(); if (item.body) physics.removeBody(item.body);
        detail.delete(key); changed = true;
      }
      for (const key of wanted) if (!detail.has(key)) {
        const [tx, tz] = key.split(':').map(Number) as [number, number];
        const chunk = compileChunk(doc, tx, tz);
        const lot=lotDressing.tiles.get(key);
        const plants=[...legacyPlants.filter(p=>p.origin.x>=chunk.bounds.minX&&p.origin.x<chunk.bounds.maxX&&p.origin.z>=chunk.bounds.minZ&&p.origin.z<chunk.bounds.maxZ),...(lot?.plants??[])];
        const surface=appendLotMesh(cityChunkSurface(chunk),cityLotTileMesh(doc,chunk,lot));
        const art = scene.addIslandTile('city-play-' + key, surface,plants);
        const body = chunk.collider
          ? physics.createStaticTriangleMesh(chunk.collider, false, plants.flatMap(getPlantTrunks), CUSTOM_GROUND_GROUPS) : null;
        detail.set(key, { dispose: art.dispose, body });
        changed = true;
      }
      if (changed) {
        overview?.dispose();
        overview = scene.addIslandTile('city-play-overview', cityOverview(doc, new Set(detail.keys())));
      }
      // Roads whose corridor intersects the resident area (+ margin).
      const reach = tileSpan * 2.5 + 90;
      const edges = joined.roadEdges.filter(edge => edge.points.some(p =>
        Math.abs(p.x - center.x) < reach && Math.abs(p.z - center.z) < reach));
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
      const near=cityPlayPlacements(doc,catalog,center);
      const drivable=near.filter(({p})=>playPlacementKind(catalog,p)==='drivable').slice(0,16);
      const drivableIds=new Set(drivable.map(({p})=>p.id));
      if(driving)drivableIds.add(driving.placement.id);
      const nextObjectKey=near.map(({p})=>p.id).sort().join(',')+'|'+[...drivableIds].sort().join(',');
      if(nextObjectKey===objectKey)return;
      objectKey=nextObjectKey;residentPlacementCount=near.length;
      for (const [id, drive] of drives) if (!drivableIds.has(id) && drive !== driving) {
        drive.art.dispose(); physics.removeBody(drive.body); drives.delete(id);
      }
      for (const { p } of drivable) if (!drives.has(p.id)) {
        const { entry, y, scale, position } = placementPose(p);
        const width = entry.dimensions[0] * scale[0], height = entry.dimensions[1] * scale[1];
        const length = entry.dimensions[2] * scale[2];
        const r = Math.hypot(width, length) / 2;
        const art = scene.addVehicle({
          id: 'custom-car:city-play:' + p.id,
          model: (entry.source as { modelId: string }).modelId as never,
          position, yaw: p.yaw, scale,
          bounds: { min: { x: p.point.x - r, z: p.point.z - r }, max: { x: p.point.x + r, z: p.point.z + r } },
        }, [width, height, length]);
        const halfExtents = { x: width / 2, y: height / 2, z: length / 2 };
        const body = physics.createDrivingBody({
          position: { ...p.point, y: y + halfExtents.y + .04 },
          halfExtents, yaw: p.yaw, mass: 1500, collisionGroups: CUSTOM_CAR_GROUPS,
        });
        physics.setDrivingActive(body, false);
        drives.set(p.id, {
          id: 'custom-car:city-play:' + p.id, placement: p, body, art,
          halfY: halfExtents.y, width, length, motor: initialDrivingState(p.yaw),
        });
      }
      if (objectBody) { physics.removeBody(objectBody); objectBody = null; }
      const statics = near.filter(({ p }) => !drivableIds.has(p.id));
      const facades=statics.filter(({p})=>p.authored?.facade||p.authored?.detail);
      const models=statics.filter(({p})=>!p.authored?.facade&&!p.authored?.detail);
      // Change only groups whose membership changed. Add new references before
      // retiring old ones so overlapping resident art never flashes on a tile hop.
      const wantedModels=new Map<string,typeof models>();
      for(const item of models){
        const entry=objectEntry(catalog,item.p.assetId)!,group=entry.id+':'+(item.p.authored?.trim??'');
        const list=wantedModels.get(group)??[];list.push(item);wantedModels.set(group,list);
      }
      for(const [group,old] of modelArts)if(!wantedModels.has(group)){old.handle.dispose();modelArts.delete(group);}
      for(const [group,members] of wantedModels){
        const signature=members.map(({p})=>p.id).sort().join(','),old=modelArts.get(group);
        if(signature===old?.signature)continue;
        const handle=scene.addDecorations(members.map(({p})=>{
          const {entry,scale,position}=placementPose(p);
          const r=Math.hypot(entry.dimensions[0]*scale[0],entry.dimensions[2]*scale[2])/2+1;
          return {id:'city-play:'+p.id,staticBatch:'city-play:'+group,model:(entry.source as {modelId:string}).modelId as never,
            position,yaw:p.yaw,scale,...(p.authored?.trim?{trim:p.authored.trim}:{}),
            bounds:{min:{x:p.point.x-r,z:p.point.z-r},max:{x:p.point.x+r,z:p.point.z+r}}};
        }));
        old?.handle.dispose();modelArts.set(group,{signature,handle});
      }
      const wantedSites=new Set(facades.map(({p})=>p.id));
      for(const [id,site] of siteArts)if(!wantedSites.has(id)){site.art.dispose();siteArts.delete(id);}
      for(const {p} of facades)if(!siteArts.has(p.id)){
        const mesh=p.authored?.detail?originalDetailMesh(p):facadeMesh(p);
        siteArts.set(p.id,{mesh,art:scene.addIslandTile('city-facade:'+p.id,mesh)});
      }
      // Shared collision construction: the editor shows these exact shapes.
      const collision=combineCityColliders(statics.map(({p})=>{const site=siteArts.get(p.id);return site?site.mesh.collider:cityPlacementCollider(doc,catalog,p);}));
      if(collision)objectBody=physics.createStaticTriangleMesh(collision,false,[],CUSTOM_GROUND_GROUPS);

    }
    refreshResidency(spawnCheck.point);
    cleanups.push(() => {
      overview?.dispose(); roadArt?.dispose();for(const {handle} of modelArts.values())handle.dispose();modelArts.clear();
      for (const item of detail.values()) item.dispose();
      for (const drive of drives.values()) drive.art.dispose();
      for(const site of siteArts.values())site.art.dispose();siteArts.clear();
    });

    // Bounded traffic with real bodies so cars block the player and vice versa.
    let traffic: CityTraffic | null = null;
    const trafficArt = new Map<string, { art: { dispose(): void }; body: PhysicsBody; halfY: number }>();
    function syncTraffic() {
      const snapshot = traffic?.snapshot() ?? [];
      const wanted = new Set(snapshot.map(car => car.id));
      for (const [id, item] of trafficArt) if (!wanted.has(id)) {
        item.art.dispose(); physics.removeBody(item.body); trafficArt.delete(id);
      }
      for (const [index, car] of snapshot.entries()) {
        let item = trafficArt.get(car.id);
        if (!item) {
          const definition = TRAFFIC_MODELS[index % TRAFFIC_MODELS.length]!;
          const [width, height, length] = definition.size;
          const halfExtents = { x: width / 2 * .84, y: height / 2 * .84, z: length / 2 * .84 };
          const body = physics.createAircraftBody(
            { x: car.x, y: car.y + halfExtents.y + .02, z: car.z }, halfExtents, car.yaw, CUSTOM_CAR_GROUPS);
          try {
            const art = scene.addVehicle({
              id: 'traffic:city-play:' + car.id, model: definition.model as never,
              position: [car.x, car.y + .02, car.z], yaw: car.yaw, scale: [.84, .84, .84],
              bounds: { min: { x: car.x - 3, z: car.z - 3 }, max: { x: car.x + 3, z: car.z + 3 } },
            }, definition.size);
            item = { art, body, halfY: halfExtents.y };
            trafficArt.set(car.id, item);
          } catch (error) { physics.removeBody(body); throw error; }
        }
        physics.moveAircraft(item.body, { x: car.x, y: car.y + item.halfY + .02, z: car.z }, car.yaw);
        scene.moveVehicle('traffic:city-play:' + car.id, [car.x, car.y + .02, car.z], car.yaw);
      }
    }
    function setTraffic(enabled: boolean) {
      if (enabled && !traffic) traffic = createCityTraffic(doc);
      else if (!enabled && traffic) { traffic.dispose(); traffic = null; }
      syncTraffic();
      trafficButton.textContent = traffic ? 'Traffic: on' : 'Traffic: off';
      trafficButton.setAttribute('aria-pressed', String(!!traffic));
    }
    cleanups.push(() => {
      traffic?.dispose();
      for (const item of trafficArt.values()) item.art.dispose();
    });

    const newPlayer = (position: PhysicsPose['position']) =>
      createWalkingController(physics, scene.getGroundDirections(), dt, position);
    let player = newPlayer(spawn), heading = 0, gait: 'idle' | 'walk' | 'run' = 'idle';
    cleanups.push(() => player.dispose());
    const input = createKeyboardInput(window, document);
    cleanups.push(input.dispose);
    const controls = touch ? createTouchControls(host, () => disposed) : null;
    if (controls) cleanups.push(controls.dispose);
    const hud = document.createElement('section');
    hud.className = 'custom-map-hud'; hud.setAttribute('aria-label', 'Custom map play');
    const label = document.createElement('span'); label.textContent = doc.name;
    const hint = document.createElement('output'); hint.setAttribute('role', 'status');
    const trafficButton = document.createElement('button');
    trafficButton.type = 'button';
    trafficButton.addEventListener('click', () => setTraffic(!traffic));
    const back = document.createElement('button');
    back.type = 'button'; back.textContent = 'Back to editor';
    back.addEventListener('click', exit);
    const diagnostics = document.createElement('output');
    diagnostics.id = 'city-play-diagnostics'; diagnostics.hidden = true;
    hud.append(label, hint, trafficButton, back);
    if (inspect) hud.append(diagnostics);
    host.append(hud);
    cleanups.push(() => hud.remove());
    const keys = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.preventDefault(); event.stopImmediatePropagation(); exit();
    };
    window.addEventListener('keydown', keys, true);
    cleanups.push(() => window.removeEventListener('keydown', keys, true));
    setTraffic(doc.settings.traffic);
    // Keep the F075 traffic-arrow and collision diagnostics on the only
    // remaining custom-map play route, using the actual v2 lane graph.
    const debug=createDebugOverlay(host,scene.setDebugVisibility);
    if(touch)debug.mountTouchLauncher();
    debug.addOption('Traffic arrows (cyan lanes / amber turns / pink turnarounds)',enabled=>{
      if(!enabled){scene.setTrafficArrows(null);return;}
      const graph=cityLaneGraph(doc),lanes=new Map(graph.lanes.map(lane=>[lane.id,lane]));
      const paths:ArrowPath[]=graph.lanes.map(lane=>({kind:'lane',points:lane.points}));
      for(const turn of graph.turns)paths.push({kind:lanes.get(turn.from)?.edgeId===lanes.get(turn.to)?.edgeId?'around':'turn',points:turn.points});
      scene.setTrafficArrows(buildArrowGeometry(paths,surfaceY));
    });
    cleanups.push(debug.dispose);

    const candidate = () => {
      if (driving) return undefined;
      const p = player.getPose().position;
      let closest = 2.65, best: Drive | undefined;
      for (const drive of drives.values()) {
        const q = physics.getPose(drive.body).position;
        const d = Math.hypot(p.x - q.x, p.z - q.z);
        if (d > closest || !physics.canReachBody(p, q, drive.body)) continue;
        closest = d; best = drive;
      }
      return best;
    };
    const action = () => {
      if (driving) {
        const velocity = physics.getDrivingVelocity(driving.body);
        if (Math.hypot(velocity.vx, velocity.vz) > .85) return;
        const pose = physics.getPose(driving.body), yaw = yawOf(pose);
        const offset = driving.width / 2 + .63;
        for (const sign of [-1, 1]) {
          const p = {
            x: pose.position.x + Math.cos(yaw) * offset * sign,
            z: pose.position.z - Math.sin(yaw) * offset * sign,
          };
          const y = surfaceY(p);
          if (y === null) continue;
          // Use the actually installed Rapier support surface near this
          // expected road/terrain height. Raised sidewalks may stand
          // above the carriageway query; do not spawn inside their collider.
          const stand=physics.findCharacterStand(p,PLAYER_HALF_EXTENTS,driving.body,true,y);
          if(!stand||!physics.isCharacterClear(stand,PLAYER_HALF_EXTENTS))continue;
          player = newPlayer(stand); heading = yaw; gait = 'idle';
          physics.setDrivingActive(driving.body, false);
          input.reset(); controls?.reset(); driving = undefined;
          return;
        }
      } else {
        const drive = candidate();
        if (drive) {
          player.dispose();
          physics.setDrivingActive(drive.body, true);
          driving = drive; gait = 'idle'; input.reset(); controls?.reset();
        }
      }
    };
    let residencyCenter = { ...spawnCheck.point };
    const clock = createFixedStepClock(() => {
      const snapshot = input.getSnapshot(), actions = controls?.movement(snapshot) ?? snapshot;
      const walkingFrom = driving ? null : player.getPose().position;
      if (driving) {
        const p = physics.getPose(driving.body).position;
        const axes = movementAxes(actions), velocity = physics.getDrivingVelocity(driving.body);
        const ground = cityLotSurfaceAt(doc,lotDressing,p)??cityGround(doc,p).surface;
        const moving = stepDriving(
          { ...driving.motor, ...velocity, yaw: yawOf(physics.getPose(driving.body)) },
          { throttle: Math.max(0, axes.forward), brake: Math.max(0, -axes.forward), steer: -axes.horizontal },
          dt, ground === 'sand' || ground === 'dirt'
            ? { longitudinal: .70, lateral: .64 } : undefined);
        driving.motor = moving;
        physics.setDrivingVelocity(driving.body, moving);
      } else {
        player.step(actions);
      }
      const focus = driving ? physics.getPose(driving.body).position : player.getPose().position;
      traffic?.step(dt, [{ x: focus.x, z: focus.z, radius: driving ? 2.4 : .5 }]);
      syncTraffic();
      physics.step();
      if (driving) {
        const pose = physics.getPose(driving.body), y = surfaceY(pose.position);
        if (y !== null) physics.setDrivingHeight(driving.body, y + driving.halfY + .04);
      } else {
        const p = player.getPose().position;
        gait = 'idle';
        if (p.y < doc.settings.waterLevel - .6) {
          player.dispose(); player = newPlayer(spawn); heading = 0;
        } else if (walkingFrom) {
          // As in the original game, face the actual collision-resolved
          // movement. player.step() sets intent; only physics.step() moves it.
          const dx = p.x - walkingFrom.x, dz = p.z - walkingFrom.z;
          if (Math.hypot(dx, dz) > .005) {
            heading = Math.atan2(dx, dz);
            gait = actions.sprint ? 'run' : 'walk';
          }
        }
      }
      if (Math.hypot(focus.x - residencyCenter.x, focus.z - residencyCenter.z) > 32) {
        residencyCenter = { x: focus.x, z: focus.z };
        refreshResidency(residencyCenter);
      }
      if (input.takeInteract() || controls?.takeCommand()) action();
      return true;
    });
    function render(time?: number) {
      // The first synchronous draw is not a frame tick. Only the first
      // requestAnimationFrame timestamp establishes this Play clock's epoch,
      // otherwise time spent in the title screen/editor becomes physics debt.
      const simStart=debug.active()?performance.now():undefined;
      const timing = time === undefined ? { alpha: 1, steps: 0, backlogSeconds: 0 } : clock.advance(time);
      const physicsMs=simStart===undefined?0:performance.now()-simStart;
      const { alpha } = timing;
      for (const drive of drives.values()) {
        const pose = physics.getPose(drive.body, alpha), { x, y, z } = pose.position;
        // Art origin offset was baked into the initial placement; moving
        // vehicles re-anchor at the body centre like the v1 sandbox.
        const { position } = placementPose(drive.placement);
        const dx = position[0] - drive.placement.point.x, dz = position[2] - drive.placement.point.z;
        const yaw = yawOf(pose), c = Math.cos(yaw - drive.placement.yaw), s = Math.sin(yaw - drive.placement.yaw);
        scene.moveVehicle(drive.id,
          [x + dx * c + dz * s, y - drive.halfY, z - dx * s + dz * c], yaw);
      }
      const pose = driving ? physics.getPose(driving.body, alpha) : player.getPose(alpha);
      const nearby = !!candidate();
      const text = driving ? 'WASD · Drive · E to exit'
        : nearby ? 'E · Enter vehicle' : 'WASD · Walk · Esc to return';
      if (hint.textContent !== text) hint.textContent = text;
      controls?.update(driving ? 'drive' : 'walk',
        driving ? 'Exit vehicle' : nearby ? 'Enter vehicle' : 'Interact', !!driving);
      scene.renderFrame(pose, !driving, { motion: gait, yaw: heading, seconds: physics.getStepCount() * dt });
      if(time!==undefined&&debug.active())debug.update(time,()=>{
        const counts=scene.getRenderCounts();
        return {backend:scene.backend,triangles:counts.triangles,drawCalls:counts.drawCalls,
          activeTiles:detail.size,pendingLoads:0,actors:physics.getSnapshot().characters,physicsMs,quality};
      });
      if (inspect) {const snapshot=scene.getSnapshot();diagnostics.textContent = JSON.stringify({
        position: pose.position, driving: driving?.placement.id ?? null,
        legacyPlants:legacyPlants.length,lotDressing:{dressed:lotDressing.dressedLots,patches:lotDressing.patches.length,plants:lotDressing.plants.length,parking:lotDressing.parkedBays,residentLots:[...detail.keys()].filter(k=>lotDressing.tiles.has(k)).length},trafficArrowTriangles:snapshot.trafficArrowTriangles,
        physics: { steps: physics.getStepCount(), seconds: physics.getStepCount() * dt,
          frameSteps: timing.steps, backlogSeconds: timing.backlogSeconds },
        playerArt: snapshot.playerArt,
        drivingArt:driving?scene.getVehicleArtPose(driving.id):null,
        drivingMotion:driving?(()=>{const v=physics.getDrivingVelocity(driving.body),yaw=yawOf(pose);return {yaw,speed:Math.hypot(v.vx,v.vz),forward:v.vx*Math.sin(yaw)+v.vz*Math.cos(yaw)};})():null,
        traffic: traffic?.snapshot() ?? [], trafficOn: !!traffic,
        tiles: detail.size, objects: residentPlacementCount, scenery: snapshot.scenery, vegetation: snapshot.vegetation,
        drivable: drives.size, revision: doc.revision, spawn: doc.spawn,
        bodies: physics.getSnapshot().bodies,
      });}
    }
    scene.setQualityTier(quality);
    render();
    const loop = startFrameLoop({
      requestFrame: cb => window.requestAnimationFrame(cb),
      cancelFrame: id => window.cancelAnimationFrame(id), render, onError,
    });
    cleanups.push(loop.stop);
    return { dispose, backend: scene.backend };
  } catch (error) { await dispose(); throw error; }
}
