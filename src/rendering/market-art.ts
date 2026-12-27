import { BoxGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import { MARKET, MARKET_STALLS, MARKET_TRUCKS } from '../world/market.ts';

/** F120: procedural market stalls leased in only while the weekly
 * market stands. Food trucks themselves are the registered model,
 * leased beside this art in main; here only their counters and crates. */
type MarketArtPart = 'fruit' | 'fish' | 'counter' | 'schedule-board';

export function createMarketArt(parent: Object3D, select?: MarketArtPart) {
  const root = new Group();
  const unit = new BoxGeometry(1, 1, 1);
  const sphere = new SphereGeometry(.11, 7, 5);
  const cone = new ConeGeometry(.09, .42, 5);
  const materials = new Map<string, MeshStandardMaterial>();
  const material = (color: string) => {
    let found = materials.get(color);
    if (!found) {
      found = new MeshStandardMaterial({ color, roughness: .9 });
      materials.set(color, found);
    }
    return found;
  };
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number,
    color: string, yaw = 0) => {
    const mesh = new Mesh(unit, material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.y = yaw;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  const canopyColors = {
    fruit: ['#e2703a', '#f6dfac'],
    fish: ['#2e7f8c', '#eef6f2'],
  } as const;
  const produceColors = {
    fruit: ['#f39c2c', '#e2703a', '#d94f4f', '#f2d06b'],
    fish: ['#9fc6d8', '#6fa8c4', '#d8e6ea', '#e8a2a2'],
  } as const;

  for (const [index, stall] of MARKET_STALLS.entries()) {
    if (select && (stall.kind !== select || MARKET_STALLS.findIndex(item => item.kind === select) !== index)) continue;
    const { x, z } = stall.center;
    // Counter, back shelf and side crates.
    box(x, .5, z + .55, 4.4, 1, 1.1, '#8a5f3d');
    box(x, 1.04, z + .55, 4.55, .09, 1.25, '#e8dcc0');
    box(x, .75, z - .75, 4.2, 1.5, .5, '#6e4a2f');
    box(x - 2.55, .3, z + .3, .7, .6, .7, '#a8743f');
    box(x + 2.55, .3, z + .3, .7, .6, .7, '#a8743f');
    // Posts and striped canopy sloping toward the aisle.
    for (const dx of [-2.15, 2.15]) for (const dz of [-.95, .95])
      box(x + dx, 1.25, z + dz, .11, 2.5, .11, '#6e4a2f');
    for (let i = 0; i < 8; i++) {
      const stripe = box(x - 2.1 + i * .6, 2.62, z, .6, .07, 2.7,
        canopyColors[stall.kind][i % 2]!);
      stripe.rotation.x = .16;
    }
    // Produce rows on the counter: fruit spheres, fish cones on ice.
    if (stall.kind === 'fish') box(x, 1.12, z + .55, 4.2, .07, 1, '#dceef2');
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 9; i++) {
        const px = x - 1.85 + i * .46, pz = z + .32 + row * .46;
        const color = produceColors[stall.kind][(i + row + index) % 4]!;
        if (stall.kind === 'fruit') {
          const fruit = new Mesh(sphere, material(color));
          fruit.position.set(px, 1.2, pz);
          fruit.castShadow = true;
          root.add(fruit);
        } else {
          const fish = new Mesh(cone, material(color));
          fish.position.set(px, 1.2, pz);
          fish.rotation.set(Math.PI / 2, 0, (i % 3 - 1) * .3);
          fish.scale.set(1, 1, .45);
          root.add(fish);
        }
      }
  }

  // Truck service counters and crates in front of each leased truck.
  for (const truck of MARKET_TRUCKS) {
    if (select && (select !== 'counter' || truck !== MARKET_TRUCKS[0])) continue;
    const { x } = truck.center;
    box(x, .48, -132.15, 2.6, .96, .55, '#38786d');
    box(x, 1, -132.15, 2.75, .08, .68, '#ecd2a2');
    box(x + 2.1, .3, -132.3, .7, .6, .7, '#a8743f');
    box(x - 2.1, .3, -132.3, .7, .6, .7, '#a8743f');
    for (let i = 0; i < 5; i++) {
      const item = new Mesh(sphere, material(produceColors.fruit[i % 4]!));
      item.position.set(x - .9 + i * .45, 1.12, -132.15);
      item.scale.setScalar(.8);
      root.add(item);
    }
  }

  // Bunting across the aisle between stall row and fountain.
  const flagColors = ['#e2703a', '#2e7f8c', '#f2d06b', '#d94f6a'];
  if (!select) for (const z of [-153.5, -135.5])
    for (let i = 0; i <= 24; i++) {
      const x = 1173 + i * .92;
      const sag = Math.sin(i / 24 * Math.PI) * -.35;
      const flag = box(x, 3.1 + sag, z, .34, .42, .03, flagColors[i % 4]!);
      flag.rotation.z = (i % 2 ? 1 : -1) * .12;
    }
  if (!select) for (const x of [1172.6, 1195.4]) for (const z of [-153.5, -135.5])
    box(x, 1.55, z, .1, 3.1, .1, '#6e4a2f');

  // Schedule board by the south sign, present with the market art only;
  // the closed-day hint points at the permanent square sign instead.
  if (!select || select === 'schedule-board') {
    box(MARKET.sign.x, .75, MARKET.sign.z - 1.4, 1.5, 1.5, .08, '#2e6f73');
    box(MARKET.sign.x, 1.32, MARKET.sign.z - 1.45, 1.3, .3, .04, '#f6dfac');
  }

  parent.add(root);
  return {
    dispose() {
      root.removeFromParent();
      unit.dispose(); sphere.dispose(); cone.dispose();
      for (const found of materials.values()) found.dispose();
    },
  };
}
