import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial } from 'three/webgpu';
import type { Object3D } from 'three/webgpu';

export interface AirfieldMarking {
  readonly x: number; readonly z: number; readonly height: number; readonly width: number;
  readonly length: number; readonly yaw: number; readonly color: string;
}

export function createAirfieldMarkings(parent: Object3D, markings: readonly AirfieldMarking[]) {
  const positions: number[] = [], colors: number[] = [];
  for (const mark of markings) {
    const cos = Math.cos(mark.yaw), sin = Math.sin(mark.yaw), color = new Color(mark.color);
    for (const [a, b] of [[-1,-1],[-1,1],[1,-1],[-1,1],[1,1],[1,-1]] as const) {
      const x = a * mark.width / 2, z = b * mark.length / 2;
      positions.push(mark.x + x * cos + z * sin, mark.height, mark.z - x * sin + z * cos);
      colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  const material = new MeshBasicMaterial({ vertexColors: true });
  const mesh = new Mesh(geometry, material);
  parent.add(mesh);
  return { dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); } };
}
