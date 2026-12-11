type Point = { readonly x: number; readonly z: number };
type Bounds = { readonly min: Point; readonly max: Point };
export type ChunkState = 'requested' | 'loading' | 'active' | 'inactive';
export interface ChunkOverviewTile {
  readonly coordinates: Point;
  readonly state: ChunkState;
  readonly protected: boolean;
}

const STATES: Readonly<Record<ChunkState, string>> = {
  requested: 'Requested', loading: 'Loading', active: 'Active', inactive: 'Retained',
};
const NS = 'http://www.w3.org/2000/svg';

export function chunkViewBox(island: Bounds, player: Point, tileSize: number, fitIsland: boolean): Bounds {
  if (fitIsland) return {
    min: { x: island.min.x - tileSize / 2, z: island.min.z - tileSize / 2 },
    max: { x: island.max.x + tileSize / 2, z: island.max.z + tileSize / 2 },
  };
  return {
    min: { x: player.x - 6 * tileSize, z: player.z - 4 * tileSize },
    max: { x: player.x + 6 * tileSize, z: player.z + 4 * tileSize },
  };
}

export function chunkMapCells(tiles: readonly ChunkOverviewTile[], tileSize: number) {
  return tiles.map(tile => ({
    ...tile,
    x: tile.coordinates.x * tileSize,
    z: tile.coordinates.z * tileSize,
  }));
}

/** Diagnostic projection only. Neither DOM controls nor sampled data own world state. */
export function createChunkOverview(page: Document, island: Bounds, tileSize: number, image: string) {
  const section = page.createElement('section');
  section.className = 'chunk-debug';
  const label = page.createElement('label');
  const toggle = page.createElement('input');
  toggle.type = 'checkbox';
  label.append(toggle, 'Chunk overview');
  const content = page.createElement('div');
  content.id = 'chunk-debug-content';
  content.hidden = true;
  toggle.setAttribute('aria-controls', content.id);
  const tools = page.createElement('div');
  tools.className = 'chunk-debug__tools';
  const fit = page.createElement('button');
  fit.type = 'button';
  fit.textContent = 'Fit island';
  fit.setAttribute('aria-pressed', 'false');
  const counts = page.createElement('span');
  counts.className = 'chunk-debug__counts';
  counts.textContent = 'Waiting for chunks…';
  tools.append(fit, counts);
  const svg = <K extends keyof SVGElementTagNameMap>(tag: K) => page.createElementNS(NS, tag);
  const attr = (node: SVGElement, values: Record<string, number | string>): void => {
    for (const [name, value] of Object.entries(values)) node.setAttribute(name, String(value));
  };
  const rect = (node: SVGRectElement, bounds: Bounds): void => attr(node, {
    x: bounds.min.x, y: bounds.min.z,
    width: bounds.max.x - bounds.min.x, height: bounds.max.z - bounds.min.z,
  });
  const canvas = svg('svg');
  canvas.classList.add('chunk-debug__map');
  attr(canvas, { role: 'img', 'aria-label': 'North-up chunk map: player and camera bounds' });
  const map = svg('image');
  attr(map, { href: image, x: island.min.x, y: island.min.z,
    width: island.max.x - island.min.x, height: island.max.z - island.min.z });
  const defs = svg('defs');
  const pattern = svg('pattern');
  attr(pattern, { id: 'chunk-debug-grid', width: tileSize, height: tileSize, patternUnits: 'userSpaceOnUse' });
  const line = svg('path');
  attr(line, { d: `M0 ${tileSize} V0 H${tileSize}`, 'vector-effect': 'non-scaling-stroke' });
  pattern.append(line);
  defs.append(pattern);
  const grid = svg('rect');
  grid.classList.add('chunk-debug__grid');
  grid.setAttribute('fill', 'url(#chunk-debug-grid)');
  const cells = svg('g');
  const camera = svg('rect');
  camera.classList.add('chunk-debug__camera');
  const playerDot = svg('circle');
  playerDot.classList.add('chunk-debug__player');
  canvas.append(defs, map, grid, cells, camera, playerDot);
  const legend = page.createElement('ul');
  legend.className = 'chunk-debug__legend';
  const legendEntries: [string, string][] = [...Object.entries(STATES), ['protected', 'Collision protected'],
    ['camera', 'Camera bounds'], ['player', 'Player']];
  for (const [key, name] of legendEntries) {
    const item = page.createElement('li');
    item.dataset.key = key;
    item.textContent = name;
    legend.append(item);
  }
  content.append(tools, canvas, legend);
  section.append(label, content);

  let fitIsland = false;
  let latest: Point | undefined;
  const showBounds = (): void => {
    if (!latest) return;
    const view = chunkViewBox(island, latest, tileSize, fitIsland);
    const width = view.max.x - view.min.x;
    attr(canvas, { viewBox: `${view.min.x} ${view.min.z} ${width} ${view.max.z - view.min.z}` });
    rect(grid, view);
    attr(playerDot, { cx: latest.x, cy: latest.z, r: width * .009 });
  };
  const change = () => { content.hidden = !toggle.checked; };
  const changeFit = () => {
    fitIsland = !fitIsland;
    fit.setAttribute('aria-pressed', String(fitIsland));
    showBounds();
  };
  toggle.addEventListener('change', change);
  fit.addEventListener('click', changeFit);
  return {
    element: section,
    enabled: () => toggle.checked,
    update(player: Point, cameraBounds: Bounds, tiles: readonly ChunkOverviewTile[]): void {
      latest = player;
      showBounds();
      rect(camera, cameraBounds);
      const elements = page.createDocumentFragment();
      const tally: Record<ChunkState, number> = { requested: 0, loading: 0, active: 0, inactive: 0 };
      let protectedCount = 0;
      for (const tile of chunkMapCells(tiles, tileSize)) {
        const cell = svg('rect');
        attr(cell, { x: tile.x, y: tile.z, width: tileSize, height: tileSize, 'data-state': tile.state,
          'data-protected': String(tile.protected) });
        cell.classList.add('chunk-debug__tile');
        elements.append(cell);
        tally[tile.state]++;
        if (tile.protected) protectedCount++;
      }
      cells.replaceChildren(elements);
      counts.textContent = `${tileSize} m tiles · ${tally.active} active · ${tally.loading} loading · ${protectedCount} protected`;
    },
    dispose(): void {
      toggle.removeEventListener('change', change);
      fit.removeEventListener('click', changeFit);
      section.remove();
      latest = undefined;
    },
  };
}
