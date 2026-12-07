/** R005/R048: immutable spatial definition, independent of a running scene session. */
export interface WorldDefinition {
  readonly id: string;
  readonly revision: number;
  readonly seed: string;
  readonly tileSize: number;
}

export interface TileCoordinates {
  readonly x: number;
  readonly z: number;
}

export interface TileIdentity {
  readonly id: string;
  readonly worldId: string;
  readonly worldRevision: number;
  readonly coordinates: TileCoordinates;
  readonly bounds: { readonly min: TileCoordinates; readonly max: TileCoordinates };
}

export interface WorldContextSnapshot {
  readonly worldId: string;
  readonly revision: number;
  readonly disposed: boolean;
}

export interface WorldContext {
  readonly definition: WorldDefinition;
  getTile(coordinates: TileCoordinates): TileIdentity;
  getTileAt(position: TileCoordinates): TileIdentity;
  getSnapshot(): WorldContextSnapshot;
  dispose(): void;
}

/** A revision identifies both the seed and spatial grid; change it when either changes. */
export function createWorldDefinition(options: WorldDefinition): WorldDefinition {
  if (typeof options.id !== 'string' || options.id.length > 64
    || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(options.id)
    || !Number.isSafeInteger(options.revision) || options.revision < 1
    || typeof options.seed !== 'string' || options.seed.length === 0 || options.seed.length > 128
    || options.seed.trim() !== options.seed
    || !Number.isFinite(options.tileSize) || options.tileSize <= 0) {
    throw new Error('Invalid world definition.');
  }
  return Object.freeze({ id: options.id, revision: options.revision, seed: options.seed, tileSize: options.tileSize });
}

function axisBounds(coordinate: number, size: number): readonly [number, number] {
  if (!Number.isSafeInteger(coordinate) || !Number.isSafeInteger(coordinate + 1)) {
    throw new Error('Invalid tile coordinate.');
  }
  const min = coordinate * size;
  const max = (coordinate + 1) * size;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
    throw new Error('Tile bounds are not representable.');
  }
  return [min === 0 ? 0 : min, max === 0 ? 0 : max];
}

/** Half-open bounds use the same multiplication on either side of every shared seam. */
function axisAt(position: number, size: number): number {
  if (!Number.isFinite(position)) throw new Error('Invalid world position.');
  let coordinate = Math.floor(position / size);
  const [min, max] = axisBounds(coordinate, size);
  // Correct division rounding at a representable seam, including negative underflow to -0.
  if (position < min) coordinate -= 1;
  else if (position >= max) coordinate += 1;
  const [correctedMin, correctedMax] = axisBounds(coordinate, size);
  if (position < correctedMin || position >= correctedMax) {
    throw new Error('World position cannot be assigned to a tile.');
  }
  return coordinate === 0 ? 0 : coordinate;
}

/** Owns session validity only; adapters and their resources remain owned by the root. */
export function createWorldContext(source: WorldDefinition): WorldContext {
  const definition = createWorldDefinition(source);
  let disposed = false;
  const assertActive = (): void => { if (disposed) throw new Error('World context disposed.'); };
  const getTile = (coordinates: TileCoordinates): TileIdentity => {
    assertActive();
    const x = coordinates.x === 0 ? 0 : coordinates.x;
    const z = coordinates.z === 0 ? 0 : coordinates.z;
    const [minX, maxX] = axisBounds(x, definition.tileSize);
    const [minZ, maxZ] = axisBounds(z, definition.tileSize);
    return Object.freeze({ id: `${definition.id}@${definition.revision}:${x},${z}`,
      worldId: definition.id, worldRevision: definition.revision,
      coordinates: Object.freeze({ x, z }),
      bounds: Object.freeze({ min: Object.freeze({ x: minX, z: minZ }), max: Object.freeze({ x: maxX, z: maxZ }) }) });
  };
  return Object.freeze({
    definition, getTile,
    getTileAt(position: TileCoordinates): TileIdentity {
      assertActive();
      return getTile({ x: axisAt(position.x, definition.tileSize), z: axisAt(position.z, definition.tileSize) });
    },
    getSnapshot: (): WorldContextSnapshot => Object.freeze({ worldId: definition.id, revision: definition.revision, disposed }),
    dispose() { disposed = true; },
  });
}
