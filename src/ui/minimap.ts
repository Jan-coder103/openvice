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

/** A static image, separate from the moving marker and from the 3D renderer. */
export function buildMinimapImage(bounds: Bounds, layers: readonly MapLayer[], buildings: readonly Bounds[]): string {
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds.min.x} ${bounds.min.z} ${width} ${height}"><rect x="${bounds.min.x}" y="${bounds.min.z}" width="${width}" height="${height}" fill="${colors.water}"/>${shapes.join('')}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function createMinimap(host: HTMLElement, bounds: Bounds, image: string, initialPosition: Point) {
  const map = document.createElement('div');
  map.className = 'game-minimap';
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', 'North-up island minimap; yellow dot is your position.');
  const backdrop = document.createElement('img');
  backdrop.src = image;
  backdrop.alt = '';
  const compass = document.createElement('span');
  compass.className = 'game-minimap__north';
  compass.textContent = '▲ N';
  const marker = document.createElement('span');
  marker.className = 'game-minimap__player';
  map.append(backdrop, compass, marker);
  let lastX: number | undefined, lastZ: number | undefined;
  const update = (position: Point) => {
    if (position.x === lastX && position.z === lastZ) return;
    lastX = position.x; lastZ = position.z;
    const { x, z } = projectToMinimap(position, bounds);
    marker.style.translate = `${x * 100}% ${z * 100}%`;
  };
  update(initialPosition);
  host.append(map);
  return { update, dispose: () => map.remove() };
}
