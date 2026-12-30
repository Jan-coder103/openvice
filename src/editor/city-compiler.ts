import { CITY_TILE_CELLS, cityCells, cityTilesPerSide, expandRle, tileAt, tileKey } from './city.ts';
import type { CityDocument, Placement, RoadEdge, Zone, Parcel } from './city.ts';
import { edgePath, roadProfile, roadHalf } from './city-road-profiles.ts';
import { coastVertexY, citySurfaceIndex } from './city-coast.ts';

/**
 * F133 shared chunk compilation. Canonical city data compiles into bounded
 * per-tile render/collision chunks; only dirty tiles (plus seam neighbours,
 * whose border vertices and road/zone membership can change) recompile.
 * Derived data is never serialized back into the document.
 */
export type CompiledChunk = {
  key: string; tx: number; tz: number; revision: number;
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  /** Non-indexed land triangles, xyz per vertex. */
  positions: Float32Array;
  /** Surface index per triangle. */
  surfaces: Uint8Array;
  /** Indexed collision triangles over the tile vertex grid. */
  collider: { vertices: Float32Array; indices: Uint32Array } | null;
  placements: Placement[]; roadEdges: RoadEdge[]; zones: Zone[]; parcels: Parcel[];
  landCells: number; shoreTriangles: number; retainedBytes: number;
};

const inBounds = (x: number, z: number, b: CompiledChunk['bounds']) =>
  x >= b.minX && x < b.maxX && z >= b.minZ && z < b.maxZ;

export function compileChunk(doc: CityDocument, tx: number, tz: number): CompiledChunk {
  const cells = cityCells(doc), half = doc.extent / 2, size = CITY_TILE_CELLS * doc.cellSize;
  const bounds = {
    minX: -half + tx * size, minZ: -half + tz * size,
    maxX: -half + (tx + 1) * size, maxZ: -half + (tz + 1) * size,
  };
  const tile = tileAt(doc, tx, tz);
  const positions: number[] = [], surfaces: number[] = [];
  const vertices: number[] = [], indices: number[] = [];
  let landCells = 0, shoreTriangles = 0;
  if (tile) {
    const grid = expandRle(tile.surfaces, CITY_TILE_CELLS ** 2);
    const side = CITY_TILE_CELLS + 1, cell=citySurfaceIndex(doc);
    for (let z = 0; z < side; z++) for (let x = 0; x < side; x++)
      vertices.push(bounds.minX + x * doc.cellSize, coastVertexY(doc,tx*CITY_TILE_CELLS+x,tz*CITY_TILE_CELLS+z,tile.heights[z * side + x]!,cell),
        bounds.minZ + z * doc.cellSize);
    const vertex = (x: number, z: number) => {
      const i = (z * side + x) * 3;
      return [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!] as const;
    };
    const neighbourGrids = new Map<string,number[]>();
    const wet = (x:number,z:number) => {
      if(x>=0&&z>=0&&x<CITY_TILE_CELLS&&z<CITY_TILE_CELLS)return grid[z*CITY_TILE_CELLS+x]===0;
      const cx=tx*CITY_TILE_CELLS+x,cz=tz*CITY_TILE_CELLS+z;
      if(cx<0||cz<0||cx>=cells||cz>=cells)return true;
      const nx=Math.floor(cx/CITY_TILE_CELLS),nz=Math.floor(cz/CITY_TILE_CELLS),key=tileKey(nx,nz);
      let other=neighbourGrids.get(key);
      if(!other){const neighbour=tileAt(doc,nx,nz);if(!neighbour)return true;
        other=expandRle(neighbour.surfaces,CITY_TILE_CELLS**2);neighbourGrids.set(key,other);}
      return other[(cz%CITY_TILE_CELLS)*CITY_TILE_CELLS+cx%CITY_TILE_CELLS]===0;
    };
    // Visible shoreline faces share their exact triangles with the collision
    // mesh. No artificial wall extends above the authored terrain surface.
    // Neighbour lookup crosses tile seams, so a land/land seam has no wall.
    const shore=(a:number,b:number,surface:number)=>{
      const A=vertices.slice(a*3,a*3+3),B=vertices.slice(b*3,b*3+3);
      if(A[1]!<=doc.settings.waterLevel&&B[1]!<=doc.settings.waterLevel)return;
      const y=Math.min(doc.settings.waterLevel-.12,A[1]!-.01,B[1]!-.01);
      const C=[A[0]!,y,A[2]!],D=[B[0]!,y,B[2]!],base=vertices.length/3;
      vertices.push(...C,...D);indices.push(a,base,b,b,base,base+1);
      positions.push(...A,...C,...B,...B,...C,...D);surfaces.push(surface,surface);shoreTriangles+=2;
    };
    for (let z = 0; z < CITY_TILE_CELLS; z++) for (let x = 0; x < CITY_TILE_CELLS; x++) {
      const cx = tx * CITY_TILE_CELLS + x, cz = tz * CITY_TILE_CELLS + z;
      if (cx >= cells || cz >= cells) continue;
      const surface = grid[z * CITY_TILE_CELLS + x]!;
      if (surface === 0) continue;
      landCells++;
      const a = vertex(x, z), b = vertex(x + 1, z), c = vertex(x, z + 1), d = vertex(x + 1, z + 1);
      const base = z * side + x;
      const raw=tile.heights;
      // Preserve the canonical centre and unmodified interior edges while
      // dropping coastal sand corners toward the water plane.
      if(a[1]!==raw[base]||b[1]!==raw[base+1]||c[1]!==raw[base+side]||d[1]!==raw[base+side+1]){
        const mid=[a[0]+doc.cellSize/2,(raw[base+1]!+raw[base+side]!)/2,a[2]+doc.cellSize/2];
        const m=vertices.length/3;vertices.push(...mid);
        positions.push(...a,...c,...mid,...c,...d,...mid,...d,...b,...mid,...b,...a,...mid);
        surfaces.push(surface,surface,surface,surface);
        indices.push(base,base+side,m,base+side,base+side+1,m,base+side+1,base+1,m,base+1,base,m);
      }else{
        positions.push(...a, ...c, ...b, ...b, ...c, ...d);
        surfaces.push(surface, surface);
        indices.push(base, base + side, base + 1, base + 1, base + side, base + side + 1);
      }
      if(wet(x,z-1))shore(base+1,base,surface);
      if(wet(x+1,z))shore(base+side+1,base+1,surface);
      if(wet(x,z+1))shore(base+side,base+side+1,surface);
      if(wet(x-1,z))shore(base,base+side,surface);
    }
  }
  const placements = doc.placements.filter(p => inBounds(p.point.x, p.point.z, bounds));
  const roadEdges = doc.roadEdges.filter(e => {
    const points=edgePath(e),p=roadProfile(e.profile),pad=p?roadHalf(p)+1:0;
    for(let i=1;i<points.length;i++){
      const a=points[i-1]!,b=points[i]!;
      if(Math.min(a.x,b.x)-pad<=bounds.maxX&&Math.max(a.x,b.x)+pad>=bounds.minX&&Math.min(a.z,b.z)-pad<=bounds.maxZ&&Math.max(a.z,b.z)+pad>=bounds.minZ)return true;
    }
    return false;
  });
  const touchesTile=(shape:Zone|Parcel)=>{
    let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    for(const p of shape.points){minX=Math.min(minX,p.x);minZ=Math.min(minZ,p.z);maxX=Math.max(maxX,p.x);maxZ=Math.max(maxZ,p.z);}
    return minX<=bounds.maxX&&maxX>=bounds.minX&&minZ<=bounds.maxZ&&maxZ>=bounds.minZ;
  };
  const zones=doc.zones.filter(touchesTile),parcels=doc.parcels.filter(touchesTile);
  const pos = Float32Array.from(positions), surf = Uint8Array.from(surfaces);
  const collider = indices.length
    ? { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) } : null;
  return {
    key: tileKey(tx, tz), tx, tz, revision: doc.revision, bounds,
    positions: pos, surfaces: surf, collider, placements, roadEdges, zones, parcels, landCells, shoreTriangles,
    retainedBytes: pos.byteLength + surf.byteLength +
      (collider ? collider.vertices.byteLength + collider.indices.byteLength : 0),
  };
}

/** Dirty tiles plus their seam neighbours, clipped to the map. */
export function expandDirty(doc: CityDocument, keys: Iterable<string>): string[] {
  const perSide = cityTilesPerSide(doc), out = new Set<string>();
  for (const key of keys) {
    const [tx, tz] = key.split(':').map(Number);
    if (tx === undefined || tz === undefined || !Number.isInteger(tx) || !Number.isInteger(tz)) continue;
    for (let z = tz - 1; z <= tz + 1; z++) for (let x = tx - 1; x <= tx + 1; x++)
      if (x >= 0 && z >= 0 && x < perSide && z < perSide) out.add(tileKey(x, z));
  }
  return [...out].sort();
}

export type CompileStats = {
  compiled: number; discarded: number; retainedChunks: number; retainedBytes: number;
  lastMs: number;
};

/**
 * Async, bounded chunk cache. A newer request supersedes in-flight work:
 * chunks compiled for an outdated revision are discarded, never installed.
 * The cache is LRU-bounded so a 2 km map is never always-resident.
 */
export function createCityCompiler(options: {
  maxChunks?: number;
  yieldControl?: () => Promise<void>;
  now?: () => number;
} = {}) {
  const maxChunks = options.maxChunks ?? 256;
  const yieldControl = options.yieldControl ??
    (() => new Promise<void>(resolve => setTimeout(resolve, 0)));
  const now = options.now ?? (() => performance.now());
  const cache = new Map<string, CompiledChunk>();
  let generation = 0, compiled = 0, discarded = 0, lastMs = 0;
  const install = (chunk: CompiledChunk) => {
    cache.delete(chunk.key);
    cache.set(chunk.key, chunk);
    while (cache.size > maxChunks) cache.delete(cache.keys().next().value as string);
  };
  return {
    /**
     * Compile the requested tiles (dirty set is seam-expanded first).
     * Resolves with the keys actually installed; superseded work resolves
     * with what landed before the newer request took over.
     */
    async compile(doc: CityDocument, dirty: Iterable<string>): Promise<string[]> {
      const mine = ++generation, started = now(), installed: string[] = [];
      for (const key of expandDirty(doc, dirty)) {
        const [tx, tz] = key.split(':').map(Number) as [number, number];
        const chunk = compileChunk(doc, tx, tz);
        compiled++;
        await yieldControl();
        if (mine !== generation || chunk.revision !== doc.revision) { discarded++; continue; }
        install(chunk); installed.push(key);
      }
      lastMs = now() - started;
      return installed;
    },
    get(key: string): CompiledChunk | undefined {
      const chunk = cache.get(key);
      if (chunk) { cache.delete(key); cache.set(key, chunk); }
      return chunk;
    },
    /** Play may start only once the spawn neighbourhood has collision. */
    collisionReady(doc: CityDocument): boolean {
      if (!doc.spawn) return false;
      const half = doc.extent / 2, size = CITY_TILE_CELLS * doc.cellSize;
      const tx = Math.floor((doc.spawn.x + half) / size);
      const tz = Math.floor((doc.spawn.z + half) / size);
      for (let z = tz - 1; z <= tz + 1; z++) for (let x = tx - 1; x <= tx + 1; x++) {
        if (x < 0 || z < 0 || x >= cityTilesPerSide(doc) || z >= cityTilesPerSide(doc)) continue;
        const chunk = cache.get(tileKey(x, z));
        if (!chunk || chunk.revision !== doc.revision) return false;
      }
      return true;
    },
    invalidateAll() { generation++; cache.clear(); },
    stats(): CompileStats {
      let bytes = 0;
      for (const chunk of cache.values()) bytes += chunk.retainedBytes;
      return {
        compiled, discarded, retainedChunks: cache.size,
        retainedBytes: bytes, lastMs,
      };
    },
  };
}
export type CityCompiler = ReturnType<typeof createCityCompiler>;
