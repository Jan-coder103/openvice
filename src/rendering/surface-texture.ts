import type { Node } from 'three/webgpu';
import {
  BufferAttribute, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial,
  MeshStandardMaterial, MeshStandardNodeMaterial, RepeatWrapping, RGBAFormat,
} from 'three/webgpu';
import type { BufferGeometry, Material } from 'three/webgpu';
import { attribute, diffuseColor, floor, fract, materialColor, max, min, mix, positionWorld, renderGroup, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { FINISH, SLAB_LENGTH, windowLitAt } from '../world/surface-finish.ts';
import { FOUNDATION_DIRT, FOUNDATION_GRASS } from '../world/foundation-verges.ts';
import type { TerrainLight } from './terrain-light.ts';
import type { WaterLayer } from './water.ts';
import type { createRainPuddles } from './rain-puddles.ts';
import type { RainSky } from './rain-sky.ts';
import { createGroundLayer } from './ground.ts';
import { DEFAULT_GROUND_VARIANT, type GroundVariant } from './ground-maps.ts';
import type { QualityTier } from '../quality/index.ts';
import type { SunShadow } from './shadows.ts';

export const FINISH_SIZE = 128;
export const FINISH_ATTRIBUTE = 'surfaceFinish';
export const FRAME_ATTRIBUTE = 'surfaceFrame';
const period = 2.4;
const ease = (n: number) => n * n * (3 - 2 * n);

function hash(x: number, y: number, seed: number): number {
  let bits = Math.imul(x + 13, 374761393) ^ Math.imul(y + 23, 668265263) ^ seed;
  bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
}

function noise(u: number, v: number, cols: number, rows: number, seed: number): number {
  const x = u * cols, y = v * rows, i = Math.floor(x), j = Math.floor(y);
  const a = ease(x - i), b = ease(y - j);
  const wrap = (n: number, modulus: number) => ((n % modulus) + modulus) % modulus;
  const at = (col: number, row: number) => hash(wrap(col, cols), wrap(row, rows), seed);
  return ((1 - a) * at(i, j) + a * at(i + 1, j)) * (1 - b)
    + ((1 - a) * at(i, j + 1) + a * at(i + 1, j + 1)) * b;
}

/** Signed detail packed into RGBA. Interpolation and mips happen in linear space. */
export function finishSample(u: number, v: number): readonly [number, number, number, number] {
  const centered = (x: number, y: number, cols: number, rows: number, seed: number) =>
    noise(x, y, cols, rows, seed) - .5;
  const aggregate = centered(u, v, 41, 41, 17) * .49 + centered(u, v, 9, 8, 21) * .33
    + centered(u, v, 3, 3, 34) * .22;
  const bend = .018 * centered(u, v, 3, 5, 65);
  const grain = centered(u, v + bend, 3, 32, 51) * .50 + centered(u, v, 6, 9, 93) * .24
    + centered(u, v + bend, 10, 58, 31) * .16;
  const pores = centered(u, v, 32, 27, 85) * .32 + centered(u, v, 12, 14, 89) * .22
    + centered(u, v, 5, 4, 97) * .30;
  // No baked joint: sidewalk slab joints follow the local along/across
  // frame in the shader (sidewalkSlabShade is the CPU mirror), so they
  // stay perpendicular through curves instead of following global x/z.
  const concrete = .24 * centered(u, v, 47, 43, 61)
    + .24 * centered(u, v, 5, 6, 79);
  return [aggregate, grain, pores, concrete];
}

export function buildFinishPixels(): Uint8Array {
  const data = new Uint8Array(FINISH_SIZE ** 2 * 4);
  const sums = [0, 0, 0, 0];
  for (let y = 0; y < FINISH_SIZE; y++) for (let x = 0; x < FINISH_SIZE; x++) {
    const i = (y * FINISH_SIZE + x) * 4;
    const sampled = finishSample((x + .5) / FINISH_SIZE, (y + .5) / FINISH_SIZE);
    for (let c = 0; c < 4; c++) {
      const encoded = Math.round(255 * (.5 + sampled[c]!));
      data[i + c] = encoded;
      sums[c] = sums[c]! + encoded;
    }
  }
  // Remove seed bias so distant mips converge on the existing palette.
  const bias = sums.map(sum => Math.round(sum / FINISH_SIZE ** 2 - 127.5));
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 4; c++) {
    data[i + c] = Math.max(0, Math.min(255, data[i + c]! - bias[c]!));
  }
  return data;
}

const ranch = 'single-storey-ranch-house-3880ea';
const shop = 'one-storey-shop-row-83c958';
const boardwalk = 'boardwalk-deck-run-c1f678';
const pier = 'pier-head-platform-63662b';

export function modelFinish(model: string, y: number, nx: number, ny: number, nz: number, r: number, g: number, b: number): number {
  if (model === boardwalk || model === pier) {
    // Approved plank top; structural rails, underside, and pier weeds do not get grain.
    return y >= 1.18 && y <= 1.201 && ny > .95 && r > .34 && g > .29 && b > .24 ? FINISH.timber : FINISH.plain;
  }
  const wall = model === ranch ? [.694, .584, .392] : model === shop ? [.597, .491, .402] : null;
  if (!wall || Math.abs(ny) > .10 || ![r,g,b].every((n, i) => Math.abs(n - wall[i]!) < .0015)) return FINISH.plain;
  return Math.abs(nx) > Math.abs(nz) ? FINISH.plasterZY : FINISH.plasterXY;
}

const zoningGlass=['#34666d','#437d8a','#82b5b8'].map(hex=>new Color(hex));
const facadeGlass=['#408087','#326272'].map(hex=>new Color(hex));
const facadeModels=new Set(['procedural-house','procedural-shop','procedural-fuel-station','procedural-supermarket','procedural-marina-office']);
/** City-only approved glazing metadata/palettes; never turn arbitrary blue props into lights. */
export function catalogWindowFinish(model:string,tag:number,x:number,y:number,z:number,ny:number,r:number,g:number,b:number):number {
  if(tag===FINISH.windowLit||tag===FINISH.windowDark)return tag;
  if(Math.abs(ny)>.12||y<.45)return FINISH.plain;
  const palette=model.startsWith('zoning-')?zoningGlass:facadeModels.has(model)?facadeGlass:[];
  const reviewedRanch=model===ranch&&Math.abs(r-.0908)<.0015&&Math.abs(g-.1248)<.0015&&Math.abs(b-.1529)<.0015;
  return (reviewedRanch||palette.some(c=>Math.abs(c.r-r)<.0015&&Math.abs(c.g-g)<.0015&&Math.abs(c.b-b)<.0015))
    ?windowLitAt(x,y,z)?FINISH.windowLit:FINISH.windowDark:FINISH.plain;
}

export function createSurfaceFinishes(shadows?: SunShadow, lighting?: TerrainLight, weather = false, shadeOutput?: (output: Node<'vec4'>) => Node<'vec4'>, water?: WaterLayer, authoredIslands = false,
  puddles?: ReturnType<typeof createRainPuddles>, rainSky?: RainSky, rainExposure?: Node<'float'>,
  applyOcclusionMask?: (material: Material) => void, groundVariant: GroundVariant = DEFAULT_GROUND_VARIANT, rasterCoast?: Parameters<typeof createGroundLayer>[2]) {
  const pixels = buildFinishPixels();
  const map = new DataTexture(pixels, FINISH_SIZE, FINISH_SIZE, RGBAFormat);
  map.name = 'OpenVice asphalt / timber / plaster / concrete';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;

  const surface = attribute(FINISH_ATTRIBUTE, 'float');
  const contactGrass = surface.greaterThanEqual(FOUNDATION_GRASS).and(surface.lessThan(FOUNDATION_DIRT));
  const contactDirt = surface.greaterThanEqual(FOUNDATION_DIRT);
  const kind = contactGrass.select(FINISH.grass, contactDirt.select(FINISH.dirt, surface));
  const concrete = kind.greaterThan(4.5).and(kind.lessThan(5.5));
  const sidewalk = kind.greaterThan(FINISH.sidewalk - .5).and(kind.lessThan(FINISH.sidewalk + .5));
  const concreteLike = concrete.or(sidewalk);
  const horizontal = kind.lessThan(2.5).or(concreteLike);
  const wood = kind.greaterThan(1.5).and(kind.lessThan(2.5));
  const frame = attribute(FRAME_ATTRIBUTE, 'vec2');
  const along = wood.or(kind.greaterThan(3.5).and(concreteLike.not())).select(positionWorld.z, positionWorld.x);
  const cross = wood.select(positionWorld.x, horizontal.select(positionWorld.z, positionWorld.y));
  const globalDetail = texture(map, vec2(along, cross).div(period));
  // Sidewalk detail also follows the local frame (across scaled by the
  // nominal walk width), never the global axes.
  const localDetail = texture(map, vec2(frame.x, frame.y.mul(1.65)).div(period));
  const detail = groundVariant === 'optimized'
    ? texture(map, sidewalk.select(vec2(frame.x, frame.y.mul(1.65)), vec2(along, cross)).div(period))
    : sidewalk.select(localDetail, globalDetail);
  const signed = concreteLike.select(detail.a, kind.lessThan(1.5).select(detail.r, horizontal.select(detail.g, detail.b))).sub(.5);
  const strength = kind.lessThan(.5)
    .or(kind.greaterThan(5.5).and(sidewalk.not())).select(0, concreteLike.select(.8,
    kind.lessThan(1.5).select(.72, horizontal.select(1.05, .86))));
  // Large slabs: transverse joints every SLAB_LENGTH along the walk,
  // longitudinal joints at both edges, slight per-slab tone.
  const transverse = frame.x.div(SLAB_LENGTH).sub(frame.x.div(SLAB_LENGTH).round())
    .abs().mul(SLAB_LENGTH);
  const edgeDistance = min(frame.y, frame.y.oneMinus());
  const joint = max(smoothstep(.07, .02, transverse), smoothstep(.05, .015, edgeDistance));
  const slabHash = fract(sin(floor(frame.x.div(SLAB_LENGTH)).mul(12.9898)).mul(43758.5453));
  const slabShade = slabHash.mul(.06).add(.97).mul(joint.mul(-.28).add(1));
  const shade = signed.mul(strength).add(1).mul(sidewalk.select(slabShade, 1));
  const upgraded = new Set<string>();
  let disposed = false;
  const terrainMaterial = new MeshBasicNodeMaterial({ vertexColors: true });
  const waterPosition = water?.surfacePosition();
  if (waterPosition) terrainMaterial.positionNode = waterPosition;
  const grade = lighting?.grade() ?? shadows?.grade();
  if (shadows) shadows.receive(terrainMaterial);
  // The shadow pass borrows a caster's colorNode alpha, so custom shading
  // belongs in the output hook it never reads.
  const wetness = weather ? uniform(0).setGroup(renderGroup) : undefined;
  const wetStrength = wetness && rainExposure ? wetness.mul(rainExposure) : wetness;
  const wet = wetStrength?.mul(kind.greaterThan(.5).and(kind.lessThan(1.5)).select(1, 0));
  const dryColor = diffuseColor.rgb.mul(shade);
  // A cool darkening and a faint aggregate sheen: no reflection pass,
  // no new texture, and no effect on wood, plaster or painted markings.
  const color = wet ? dryColor.mul(vec3(1).sub(wet.mul(vec3(.39, .29, .21))))
    .add(vec3(.019, .026, .035).mul(wet).mul(detail.r.mul(.6).add(.7))) : dryColor;
  // F078: lit panes bypass the night grade with a warm interior glow; the
  // finish id already encodes the deterministic ~60% choice per window.
  // F094: procedural ground variation under the day/night grade, so night,
  // rain darkening and fog treat it like the flat color it replaces.
  const ground = createGroundLayer(authoredIslands, groundVariant, rasterCoast);
  const groundColor = ground.shade(color, kind, detail.r.sub(.5), rainExposure);
  const contact = contactGrass.select(surface.sub(FOUNDATION_GRASS),
    contactDirt.select(surface.sub(FOUNDATION_DIRT), 0));
  const soil = new Color(0x755941);
  const soilColor = vec3(soil.r, soil.g, soil.b).mul(detail.r.sub(.5).mul(.77).add(1));
  const grounded = mix(groundColor, soilColor, smoothstep(0, .91, contact).mul(.89));
  const coverage = puddles?.coverage(kind);
  const reflectionMask = puddles && coverage ? puddles.reflectionMask(coverage) : undefined;
  const outdoorColor = puddles && coverage ? puddles.shade(grounded, coverage) : grounded;
  const night = uniform(0).setGroup(renderGroup);
  const litWindow = kind.greaterThan(5.5).and(kind.lessThan(6.5)).select(1, 0);
  const gradedBase = grade ? outdoorColor.mul(grade) : outdoorColor;
  const graded = water ? water.shade(gradedBase, kind.greaterThan(FINISH.sand - .5).and(kind.lessThan(FINISH.sand + .5))) : gradedBase;
  const glow = vec3(1.15, .74, .36);
  const surfaceOutput = vec4(mix(graded, glow, litWindow.mul(night)), diffuseColor.a);
  if (shadeOutput) terrainMaterial.fog = false;
  const atmospheric = shadeOutput ? shadeOutput(surfaceOutput) : surfaceOutput;
  terrainMaterial.outputNode = rainSky && reflectionMask
    ? vec4(rainSky.shade(atmospheric.rgb, reflectionMask), atmospheric.a) : atmospheric;

  return {
    terrainMaterial, reflectionMask,
    setWetness(value: number) { if (wetness) wetness.value = value; ground.setWetness(value); },
    setGroundTier(tier: QualityTier) { ground.setTier(tier); },
    groundSnapshot: () => ground.snapshot(),
    setNightFactor(value: number) { night.value = value; },
    upgrade(model: string, source: Material, geometries: readonly BufferGeometry[], cityBuilding=false): Material {
      if (disposed || (!cityBuilding && model !== ranch && model !== shop && model !== boardwalk && model !== pier)) return source;
      if (!(source instanceof MeshStandardMaterial) || source.map || !source.vertexColors || source.transparent) return source;
      let painted = false;
      for (const geometry of geometries) {
        const color = geometry.getAttribute('color'), normal = geometry.getAttribute('normal');
        const position = geometry.getAttribute('position'), tags=geometry.getAttribute('catalogWindowFinish');
        const ids = new Float32Array(position.count);
        if (color && normal) for (let i = 0; i < ids.length; i++) {
          const finish = modelFinish(model, position.getY(i), normal.getX(i), normal.getY(i), normal.getZ(i),
            color.getX(i), color.getY(i), color.getZ(i));
          const window=cityBuilding?catalogWindowFinish(model,tags?.getX(i)??0,position.getX(i),position.getY(i),position.getZ(i),normal.getY(i),color.getX(i),color.getY(i),color.getZ(i)):FINISH.plain;
          ids[i] = window || finish;
          painted ||= ids[i] !== FINISH.plain;
        }
        geometry.setAttribute(FINISH_ATTRIBUTE, new BufferAttribute(ids, 1));
        geometry.setAttribute(FRAME_ATTRIBUTE, new BufferAttribute(new Float32Array(position.count * 2), 2));
      }
      if (!painted) return source;
      const material = new MeshStandardNodeMaterial({
        name: source.name, side: source.side, vertexColors: source.vertexColors, color: source.color,
        roughness: source.roughness, metalness: source.metalness,
      });
      material.colorNode = materialColor.mul(vec4(shade, shade, shade, 1));
      if(cityBuilding) material.emissiveNode=vec3(1.15,.74,.36).mul(litWindow.mul(night));
      // Ranch/shop are buildings: they join the occlusion bubble mask.
      if (model === ranch || model === shop) applyOcclusionMask?.(material);
      upgraded.add(model);
      source.dispose();
      return material;
    },
    dispose() { disposed = true; upgraded.clear(); terrainMaterial.dispose(); map.dispose(); ground.dispose(); },
    upgradedModels: () => [...upgraded].sort(),
    textureBytes: pixels.byteLength + ground.textureBytes,
  };
}
