import type { LightPhase } from '../rendering/day-night.ts';

export type MapLandmark = { readonly x: number; readonly z: number; readonly label: 'H' | 'RWY' | 'A' | 'IN' | 'W' | 'F' | 'C' | 'G' | 'D' | 'M' | 'L' | 'FSH' | 'P' | 'SQ' | 'PK' | 'WP' | 'FM' | 'LG' | 'CS' | 'BS' | 'JS' | 'MT' | 'HS' | 'PW' | 'WF' | 'QY' | 'CG' | 'HV' | 'CH' | 'PR' | 'RS' | 'S' };

type Point = { readonly x: number; readonly z: number };
type Bounds = { readonly min: Point; readonly max: Point };

type MapKind = 'water' | 'shallows' | 'grass' | 'asphalt' | 'concrete' | 'dirt' | 'sand' | 'wood' | 'building';
type MapLayer = { readonly kind: Exclude<MapKind, 'building'>; readonly polygon: readonly Point[] };

const colors: Record<MapKind, string> = {
  water: '#1b4e60', shallows: '#327382', grass: '#649374', asphalt: '#253942',
  concrete: '#bcc8aa', dirt: '#b48f63', sand: '#d9bb8a', wood: '#ffc57c', building: '#eddfbc',
};

/** Companion to the north-up walking camera: world +X right, -Z up. */
export function projectToMinimap(point: Point, bounds: Bounds): Point {
  return {
    x: (point.x - bounds.min.x) / (bounds.max.x - bounds.min.x),
    z: (point.z - bounds.min.z) / (bounds.max.z - bounds.min.z),
  };
}

/** Convert a north-up full-map click back into the authored world. */
export function unprojectFromIslandMap(point: Point, bounds: Bounds): Point {
  return {
    x: bounds.min.x + point.x * (bounds.max.x - bounds.min.x),
    z: bounds.min.z + point.z * (bounds.max.z - bounds.min.z),
  };
}

const LOCAL_MAP_WIDTH = 132;
const phaseIcons: Record<LightPhase, { label: string; path: string }> = {
  dawn: { label: 'Sunrise', path: 'M2 12h16M6 12a4 4 0 0 1 8 0M10 6V2m-2 2 2-2 2 2' },
  day: { label: 'Day', path: 'M13 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM10 2v2m0 12v2M2 10h2m12 0h2M4.3 4.3l1.4 1.4m8.6 8.6 1.4 1.4m0-11.4-1.4 1.4m-8.6 8.6-1.4 1.4' },
  dusk: { label: 'Sunset', path: 'M2 12h16M6 12a4 4 0 0 1 8 0M10 2v4m-2-2 2 2 2-2' },
  night: { label: 'Night', path: 'M16.5 12.5A7 7 0 0 1 7.5 3.5a7.2 7.2 0 1 0 9 9Z' },
};

/** A static image, separate from the moving marker and from the 3D renderer. */
export function buildMinimapImage(bounds: Bounds, layers: readonly MapLayer[], buildings: readonly Bounds[],
  landmarks: readonly MapLandmark[] = []): string {
  const width = bounds.max.x - bounds.min.x, height = bounds.max.z - bounds.min.z;
  const shapes: string[] = [];
  let kind: MapKind | undefined, path = '';
  const flush = () => {
    if (kind && path) shapes.push(`<path fill="${colors[kind]}" d="${path}"/>`);
    path = '';
  };
  const coord = (value: number) => Math.round(value * 10) / 10;
  for (const layer of layers) {
    if (layer.kind !== kind) { flush(); kind = layer.kind; }
    path += layer.polygon.map(({ x, z }, i) => `${i === 0 ? 'M' : 'L'}${coord(x)} ${coord(z)}`).join('') + 'Z';
  }
  flush();
  for (const { min, max } of buildings) {
    shapes.push(`<rect x="${coord(min.x)}" y="${coord(min.z)}" width="${coord(max.x - min.x)}" height="${coord(max.z - min.z)}" fill="${colors.building}"/>`);
  }
  const markerR = Math.max(6, width * .005);
  for (const { x, z, label } of landmarks) {
    shapes.push(`<circle cx="${coord(x)}" cy="${coord(z)}" r="${coord(markerR)}" fill="${label === 'W' ? '#754328' : label === 'S' ? '#2e6b34' : '#233a51'}" stroke="#f8eaca" stroke-width="${coord(markerR * .15)}"/>`,
      `<text x="${coord(x)}" y="${coord(z + markerR * .32)}" text-anchor="middle" fill="#fff3d4" font-family="sans-serif" font-weight="bold" font-size="${coord(markerR * (label === 'H' || label === 'S' ? 1.05 : .7))}">${label}</text>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds.min.x} ${bounds.min.z} ${width} ${height}"><rect x="${bounds.min.x}" y="${bounds.min.z}" width="${width}" height="${height}" fill="${colors.water}"/>${shapes.join('')}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function createMinimap(host: HTMLElement, bounds: Bounds, image: string, initialPosition: Point, resetInput: () => void, landmarks: readonly MapLandmark[] = [], canOpen = () => true,
  teleport?: { select: (point: Point) => boolean; hint: () => string | null }) {
  const map = document.createElement('div');
  map.className = 'game-minimap';
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', 'North-up island minimap; yellow dot is your position.');
  map.style.aspectRatio = `${bounds.max.x - bounds.min.x} / ${bounds.max.z - bounds.min.z}`;
  const orbit = document.createElement('div');
  orbit.className = 'game-minimap__orbit';
  const layer = document.createElement('div');
  layer.className = 'game-minimap__layer';
  const zoom = (bounds.max.x - bounds.min.x) / LOCAL_MAP_WIDTH;
  layer.style.width = layer.style.height = `${zoom * 100}%`;
  orbit.append(layer);
  const backdrop = document.createElement('img');
  backdrop.src = image;
  backdrop.alt = '';
  const compass = document.createElement('span');
  compass.className = 'game-minimap__north';
  const northArrow = document.createElement('span');
  northArrow.textContent = '▲';
  compass.append(northArrow, ' N');
  const marker = document.createElement('span');
  marker.className = 'game-minimap__player';
  layer.append(backdrop);
  const phaseBadge = document.createElement('span');
  phaseBadge.className = 'game-minimap__phase';
  phaseBadge.hidden = true;
  const phaseSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  phaseSvg.setAttribute('viewBox', '0 0 20 20');
  phaseSvg.setAttribute('aria-hidden', 'true');
  const phasePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  phaseSvg.append(phasePath);
  phaseBadge.append(phaseSvg);
  let phase: LightPhase | undefined;
  const describe = (yaw: number) => map.setAttribute('aria-label',
    `${yaw ? 'Camera-up' : 'North-up'} island minimap; yellow dot is your position.${phase ? ' ' + phaseIcons[phase].label + '.' : ''}`);
  const setPhase = (next: LightPhase | undefined) => {
    if (phase === next) return;
    phase = next;
    phaseBadge.hidden = !phase;
    if (phase) {
      phaseBadge.dataset.phase = phase;
      phaseBadge.title = phaseIcons[phase].label;
      phasePath.setAttribute('d', phaseIcons[phase].path);
    } else delete phaseBadge.dataset.phase;
    describe(lastYaw ?? 0);
  };
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'game-minimap__open';
  const touchLayout = host.classList.contains('touch-game');
  trigger.setAttribute('aria-label', touchLayout ? 'Open island map' : 'Open island map (M)');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'island-map');
  const dialog = document.createElement('dialog');
  dialog.className = 'game-map-dialog';
  dialog.id = 'island-map';
  dialog.setAttribute('aria-labelledby', 'island-map-title');
  const heading = document.createElement('header');
  heading.className = 'game-map-dialog__heading';
  const title = document.createElement('h2');
  title.id = 'island-map-title';
  title.textContent = 'Island map';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = touchLayout ? 'Close' : 'Close (M / Esc)';
  close.autofocus = true;
  heading.append(title, close);
  const caption = document.createElement('p');
  caption.textContent = '▲ N · Yellow dot: you' + (landmarks.some(p => p.label === 'H') ? ' · H: helipad' : '')
    + (landmarks.some(p => p.label === 'RWY') ? ' · RWY: runway' : '')
    + (landmarks.some(p => p.label === 'A') ? ' · A: airport' : '')
    + (landmarks.some(p => p.label === 'IN') ? ' · IN: landmark interior' : '')
    + (landmarks.some(p => p.label === 'W') ? ' · W: workshop and garage' : '')
    + (landmarks.some(p => p.label === 'D') ? ' · D: car dealership' : '')
    + (landmarks.some(p => p.label === 'FSH') ? ' · FSH: fishing spot' : '')
    + (landmarks.some(p => p.label === 'M') ? ' · M: harbor charters' : '')
    + (landmarks.some(p => p.label === 'C') ? ' · C: café' : '')
    + (landmarks.some(p => p.label === 'F') ? ' · F: roadside food' : '')
    + (landmarks.some(p => p.label === 'P') ? ' · P: Heron Key Correctional Center' : '')
    + (landmarks.some(p => p.label === 'SQ') ? ' · SQ: civic square' : '')
    + (landmarks.some(p => p.label === 'WP') ? ' · WP: waterfront pier' : '')
    + (landmarks.some(p => p.label === 'FM') ? ' · FM: Heron Key Farm' : '')
    + (landmarks.some(p => p.label === 'MT') ? ' · MT: Palms Motel' : '')
    + (landmarks.some(p => p.label === 'HS') ? ' · HS: Town Hospital' : '')
    + (landmarks.some(p => p.label === 'LG') ? ' · LG: lifeguard post' : '')
    + (landmarks.some(p => p.label === 'CS') ? ' · CS: construction site' : '')
    + (landmarks.some(p => p.label === 'BS') ? ' · BS: served bus stop' : '')
    + (landmarks.some(p => p.label === 'PW') ? ' · PW: Portside Works' : '')
    + (landmarks.some(p => p.label === 'WF') ? ' · WF: North Ridge Wind Farm' : '')
    + (landmarks.some(p => p.label === 'QY') ? ' · QY: Heron Pit Quarry' : '')
    + (landmarks.some(p => p.label === 'CG') ? ' · CG: Heron Coast Guard Station' : '')
    + (landmarks.some(p => p.label === 'HV') ? ' · HV: Heron Village' : '')
    + (landmarks.some(p => p.label === 'CH') ? ' · CH: Courthouse and Police HQ' : '')
    + (landmarks.some(p => p.label === 'PR') ? ' · PR: Palm Ridge viewpoint' : '')
    + (landmarks.some(p => p.label === 'RS') ? ' · RS: Heron Reservoir' : '')
    + (landmarks.some(p => p.label === 'S') ? ' · S: start' : '');
  const largeMap = document.createElement('div');
  largeMap.className = 'game-map-dialog__image';
  largeMap.style.setProperty('--island-ratio', String((bounds.max.x - bounds.min.x) / (bounds.max.z - bounds.min.z)));
  const largeImage = backdrop.cloneNode() as HTMLImageElement;
  largeImage.alt = 'North-up map of the island';
  const largeMarker = document.createElement('span');
  largeMarker.className = marker.className;
  largeMap.append(largeImage, largeMarker);
  let searchMarkers: [HTMLSpanElement,HTMLSpanElement] | undefined;
  let searchPoint: Point | null = null;
  function setSearchPoint(point:Point|null) {
    if(point?.x===searchPoint?.x && point?.z===searchPoint?.z)return;
    searchPoint=point;
    if(!searchMarkers){
      searchMarkers=[document.createElement('span'),document.createElement('span')];
      for(const m of searchMarkers){m.className='game-minimap__search';m.setAttribute('aria-hidden','true');}
      layer.append(searchMarkers[0]);
      largeMap.insertBefore(searchMarkers[1],largeMarker);
    }
    for(const m of searchMarkers)m.hidden=point===null;
    if(point){
      const {x,z}=projectToMinimap(point,bounds);
      for(const m of searchMarkers)m.style.translate=`${x*100}% ${z*100}%`;
    }
    captionUpdate();
  }
  const mapCaption=caption.textContent;
  let missionName='';
  let destinationPicker: { select: (point:Point)=>boolean; cancel: ()=>void } | null = null;
  let destinationInvalid = false;
  let missionMarkers: [HTMLSpanElement,HTMLSpanElement] | undefined;
  let teleportInvalid = false;
  function captionUpdate() {
    caption.textContent=destinationPicker ? destinationInvalid ? 'No safe reachable stop. Choose another point or close the map.'
      : 'Tap or click a destination. The driver stops on the nearest reachable paved road.'
      : teleportInvalid ? 'No safe landing near there. Choose another point or close the map.'
      : mapCaption+(searchPoint?' · Blue ring: last seen':'')+
      (missionName?' · Purple diamond: '+missionName:'')+
      (teleport ? ' · '+(teleport.hint() ?? 'Click the map to teleport there') : '');
    largeMap.style.cursor = destinationPicker || (teleport && !teleport.hint()) ? 'crosshair' : '';
  }
  let missionPoint: Point | null = null;
  function setMissionPoint(point:Point|null,name='') {
    if (point===missionPoint && name===missionName) return;
    missionName=name;
    missionPoint=point;
    if (!missionMarkers && point) {
      missionMarkers=[document.createElement('span'),document.createElement('span')];
      for(const m of missionMarkers){m.className='game-minimap__mission';m.setAttribute('aria-hidden','true');}
      layer.append(missionMarkers[0]);
      largeMap.insertBefore(missionMarkers[1],largeMarker);
    }
    if (missionMarkers) {
      for(const m of missionMarkers)m.hidden=point===null;
      if(point){
        const {x,z}=projectToMinimap(point,bounds);
        for(const m of missionMarkers)m.style.translate=`${x*100}% ${z*100}%`;
      }
    }
    captionUpdate();
  }
  dialog.append(heading, caption, largeMap);

  const shell = document.createElement('div');
  shell.className = 'game-minimap-shell';
  map.append(orbit, compass, marker, phaseBadge);
  const viewport = document.createElement('div');
  viewport.className = 'game-minimap-viewport';
  viewport.append(map, trigger);
  shell.append(viewport);
  const open = () => {
    if (!canOpen()) return;
    resetInput();
    teleportInvalid = false;
    captionUpdate();
    if (!dialog.open) dialog.showModal();
  };
  function finishDestination() {
    const picker = destinationPicker;
    if (!picker) return;
    destinationPicker = null;
    destinationInvalid = false;
    title.textContent = 'Island map';
    picker.cancel();
    captionUpdate();
  }
  const dismiss = () => { if (dialog.open) dialog.close(); resetInput(); finishDestination(); };
  function chooseDestination(select: (point:Point)=>boolean, cancel: ()=>void) {
    open();
    if (!dialog.open) { cancel(); return; }
    destinationPicker = { select,cancel };
    title.textContent = 'Choose a taxi destination';
    captionUpdate();
  }
  function pickDestination(event: MouseEvent) {
    if (!dialog.open || (!destinationPicker && !teleport)) return;
    const rect = largeImage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left)/rect.width, z = (event.clientY - rect.top)/rect.height;
    if (x < 0 || x > 1 || z < 0 || z > 1) return;
    const point = unprojectFromIslandMap({x,z},bounds);
    // F146: a taxi destination picker owns map clicks while it is
    // active; teleport only answers ordinary map clicks.
    if (destinationPicker) {
      if (destinationPicker.select(point)) dismiss();
      else { destinationInvalid = true; captionUpdate(); }
    } else if (teleport && !teleport.hint()) {
      if (teleport.select(point)) dismiss();
      else { teleportInvalid = true; captionUpdate(); }
    }
  }
  const onClose = () => {
    // Release held/queued input on close as well as open (Escape and
    // native dialog dismissal included), so nothing carries into play.
    if (!dialog.open) { resetInput(); if (destinationPicker) finishDestination(); }
  };
  dialog.addEventListener('close',onClose);
  largeMap.addEventListener('click',pickDestination);
  const toggle = (event: KeyboardEvent) => {
    if (event.code !== 'KeyM' || event.defaultPrevented || event.repeat || event.isComposing
      || event.ctrlKey || event.metaKey || event.altKey || document.hidden
      || event.composedPath().some(node => node instanceof Element && node.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'))) return;
    event.preventDefault();
    if (dialog.open) dismiss(); else open();
  };
  trigger.addEventListener('click', open);
  close.addEventListener('click', dismiss);
  window.addEventListener('keydown', toggle);
  let lastX: number | undefined, lastZ: number | undefined, lastYaw: number | undefined, lastDriving: boolean | undefined;
  const update = (position: Point, yaw = 0, driving = false) => {
    if (position.x === lastX && position.z === lastZ && yaw === lastYaw && driving === lastDriving) return;
    if (yaw !== lastYaw) {
      const degrees = yaw * 180 / Math.PI;
      orbit.style.rotate = northArrow.style.rotate = `${degrees}deg`;
      map.dataset.yaw = String(yaw);
      // Do not mutate accessible labels on every frame of a continuous turn.
      if (Boolean(yaw) !== Boolean(lastYaw)) describe(yaw);
    }
    if (driving !== lastDriving) map.dataset.mode = driving ? 'driving' : 'walking';
    if (position.x !== lastX || position.z !== lastZ) {
      const { x, z } = projectToMinimap(position, bounds);
      layer.style.translate = `${-x * 100}% ${-z * 100}%`;
      largeMarker.style.translate = `${x * 100}% ${z * 100}%`;
    }
    lastX = position.x; lastZ = position.z; lastYaw = yaw; lastDriving = driving;
  };
  update(initialPosition);
  host.append(shell, dialog);
  return { update, setPhase, setSearchPoint, setMissionPoint, chooseDestination, isOpen: () => dialog.open, dispose() {
    window.removeEventListener('keydown', toggle);
    dialog.removeEventListener('close',onClose);
    largeMap.removeEventListener('click',pickDestination);
    close.removeEventListener('click', dismiss);
    trigger.removeEventListener('click', open);
    dismiss();
    dialog.remove();
    shell.remove();
  } };
}
