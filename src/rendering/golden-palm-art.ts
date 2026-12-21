import { AdditiveBlending, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  SphereGeometry, TorusGeometry } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';
import { GOLDEN_PALMS } from '../gameplay/golden-palms.ts';
import type { Point } from '../world/island.ts';

/** F119: tiny procedural gilded palms. Unlit gold reads as glowing in
 * every light phase; no asset, collider, shadow or map marker. */
export function createGoldenPalmArt(parent: Object3D) {
  const root = new Group();
  const trunkGeometry = new CylinderGeometry(.045, .075, .85, 6);
  const frondGeometry = new ConeGeometry(.13, .78, 4);
  const coconutGeometry = new SphereGeometry(.085, 7, 5);
  const haloGeometry = new SphereGeometry(.62, 12, 8);
  const ringGeometry = new TorusGeometry(.42, .025, 6, 24);
  const gold = new MeshBasicMaterial({ color: '#ffcf3f' });
  const goldDark = new MeshBasicMaterial({ color: '#e09a12' });
  const halo = new MeshBasicMaterial({ color: '#ffd95e', transparent: true, opacity: .16,
    blending: AdditiveBlending, depthWrite: false });
  const palms = GOLDEN_PALMS.map((site, index) => {
    const palm = new Group();
    const trunk = new Mesh(trunkGeometry, goldDark);
    trunk.position.y = -.28;
    trunk.rotation.z = .16;
    palm.add(trunk);
    for (let i = 0; i < 6; i++) {
      const frond = new Mesh(frondGeometry, gold);
      const angle = i * Math.PI / 3;
      frond.position.set(Math.cos(angle) * .3, .22, Math.sin(angle) * .3);
      frond.rotation.set(Math.sin(angle) * 1.15, 0, -Math.cos(angle) * 1.15);
      frond.scale.set(1, 1, .38);
      palm.add(frond);
    }
    for (const dx of [-.11, .11]) {
      const coconut = new Mesh(coconutGeometry, goldDark);
      coconut.position.set(dx, .08, .05);
      palm.add(coconut);
    }
    const glow = new Mesh(haloGeometry, halo);
    glow.position.y = -.05;
    palm.add(glow);
    const ring = new Mesh(ringGeometry, gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -.78;
    palm.add(ring);
    palm.position.set(site.x, 1.25, site.z);
    root.add(palm);
    return { site, palm, phase: index * 1.37 };
  });
  parent.add(root);
  return {
    update(seconds: number, focus: Point, collected: readonly string[]) {
      const done = new Set(collected);
      for (const { site, palm, phase } of palms) {
        palm.visible = !done.has(site.id)
          && Math.hypot(focus.x - site.x, focus.z - site.z) < 95;
        if (!palm.visible) continue;
        palm.position.y = 1.25 + Math.sin(seconds * 2 + phase) * .14;
        palm.rotation.y = seconds * .9 + phase;
      }
    },
    dispose() {
      root.removeFromParent();
      for (const resource of [trunkGeometry, frondGeometry, coconutGeometry, haloGeometry,
        ringGeometry, gold, goldDark, halo]) resource.dispose();
    },
  };
}
