export type MapLandmark = { readonly x: number; readonly z: number; readonly label: 'H' | 'RWY' | 'IN' | 'W' };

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

/** Fit the entire rotated island inside its original rectangular viewport. */
export function minimapRotation(yaw: number, bounds: Bounds): { degrees: number; scale: number } {
  const width = bounds.max.x - bounds.min.x, height = bounds.max.z - bounds.min.z;
  if (!Number.isFinite(yaw) || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Invalid minimap rotation.');
  }
  const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw));
  return { degrees: yaw * 180 / Math.PI,
    scale: Math.min(width / (width * cos + height * sin), height / (width * sin + height * cos)) };
}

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
  for (const { x, z, label } of landmarks) {
    shapes.push(`<circle cx="${coord(x)}" cy="${coord(z)}" r="13" fill="#233a51" stroke="#f8eaca" stroke-width="2"/>`,
      `<text x="${coord(x)}" y="${coord(z + 4)}" text-anchor="middle" fill="#fff3d4" font-family="sans-serif" font-weight="bold" font-size="${label === 'H' ? 14 : 9}">${label}</text>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds.min.x} ${bounds.min.z} ${width} ${height}"><rect x="${bounds.min.x}" y="${bounds.min.z}" width="${width}" height="${height}" fill="${colors.water}"/>${shapes.join('')}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function createMinimap(host: HTMLElement, bounds: Bounds, image: string, initialPosition: Point, resetInput: () => void, landmarks: readonly MapLandmark[] = [], canOpen = () => true) {
  const map = document.createElement('div');
  map.className = 'game-minimap';
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', 'North-up island minimap; yellow dot is your position.');
  map.style.aspectRatio = `${bounds.max.x - bounds.min.x} / ${bounds.max.z - bounds.min.z}`;
  const layer = document.createElement('div');
  layer.className = 'game-minimap__layer';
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
  layer.append(backdrop, marker);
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
    + (landmarks.some(p => p.label === 'IN') ? ' · IN: landmark interior' : '')
    + (landmarks.some(p => p.label === 'W') ? ' · W: workshop and garage' : '');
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
  let markerScale=1;
  function setSearchPoint(point:Point|null) {
    if(point?.x===searchPoint?.x && point?.z===searchPoint?.z)return;
    searchPoint=point;
    if(!searchMarkers){
      searchMarkers=[document.createElement('span'),document.createElement('span')];
      for(const m of searchMarkers){m.className='game-minimap__search';m.setAttribute('aria-hidden','true');}
      layer.insertBefore(searchMarkers[0],marker);
      largeMap.insertBefore(searchMarkers[1],largeMarker);
    }
    for(const m of searchMarkers)m.hidden=point===null;
    if(point){
      const {x,z}=projectToMinimap(point,bounds);
      searchMarkers[0].style.setProperty('--marker-scale', String(markerScale));
      for(const m of searchMarkers)m.style.translate=`${x*100}% ${z*100}%`;
    }
    captionUpdate();
  }
  const mapCaption=caption.textContent;
  let missionName='';
  let missionMarkers: [HTMLSpanElement,HTMLSpanElement] | undefined;
  function captionUpdate() {
    caption.textContent=mapCaption+(searchPoint?' · Blue ring: last seen':'')+
      (missionName?' · Purple diamond: '+missionName:'');
  }
  let missionPoint: Point | null = null;
  function setMissionPoint(point:Point|null,name='') {
    if (point===missionPoint && name===missionName) return;
    missionName=name;
    missionPoint=point;
    if (!missionMarkers && point) {
      missionMarkers=[document.createElement('span'),document.createElement('span')];
      for(const m of missionMarkers){m.className='game-minimap__mission';m.setAttribute('aria-hidden','true');}
      layer.insertBefore(missionMarkers[0],marker);
      largeMap.insertBefore(missionMarkers[1],largeMarker);
    }
    if (missionMarkers) {
      for(const m of missionMarkers)m.hidden=point===null;
      if(point){
        const {x,z}=projectToMinimap(point,bounds);
        missionMarkers[0].style.setProperty('--marker-scale', String(markerScale));
        for(const m of missionMarkers)m.style.translate=`${x*100}% ${z*100}%`;
      }
    }
    captionUpdate();
  }
  dialog.append(heading, caption, largeMap);

  const shell = document.createElement('div');
  shell.className = 'game-minimap-shell';
  map.append(layer, compass);
  shell.append(map, trigger);
  const open = () => {
    if (!canOpen()) return;
    resetInput();
    if (!dialog.open) dialog.showModal();
  };
  const dismiss = () => { if (dialog.open) dialog.close(); };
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
    lastX = position.x; lastZ = position.z; lastYaw = yaw; lastDriving = driving;
    const { degrees, scale } = minimapRotation(yaw, bounds);
    layer.style.transform = `rotate(${degrees}deg) scale(${scale})`;
    northArrow.style.rotate = `${degrees}deg`;
    markerScale=1/scale;
    marker.style.setProperty('--marker-scale', String(markerScale));
    searchMarkers?.[0].style.setProperty('--marker-scale', String(markerScale));
    missionMarkers?.[0].style.setProperty('--marker-scale', String(markerScale));
    map.dataset.yaw = String(yaw);
    map.dataset.mode = driving ? 'driving' : 'walking';
    map.setAttribute('aria-label', `${driving ? 'Heading-up' : 'North-up'} island minimap; yellow dot is your position.`);
    const { x, z } = projectToMinimap(position, bounds);
    marker.style.translate = largeMarker.style.translate = `${x * 100}% ${z * 100}%`;
  };
  update(initialPosition);
  host.append(shell, dialog);
  return { update, setSearchPoint, setMissionPoint, isOpen: () => dialog.open, dispose() {
    window.removeEventListener('keydown', toggle);
    close.removeEventListener('click', dismiss);
    trigger.removeEventListener('click', open);
    dismiss();
    dialog.remove();
    shell.remove();
  } };
}
