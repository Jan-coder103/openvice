export type NpcDetail = 'near' | 'far';
export type ResidentDetail = 'player' | NpcDetail;
export type ResidentFocus = { x: number; z: number };

export const RESIDENT_MODELS = {
  player: 'suburban-resident-a9db9c',
  near: 'suburban-resident-a9db9c-lod2',
  far: 'suburban-resident-a9db9c-lod3',
} as const satisfies Record<ResidentDetail, string>;

export const RESIDENT_TRIANGLES = { player: 3047, near: 2276, far: 2090 } as const;

export function chooseNpcDetail(position: ResidentFocus, focus: ResidentFocus, current?: NpcDetail): NpcDetail {
  // A 4 m band avoids repeatedly changing silhouettes near the threshold.
  const limit = current === 'far' ? 18 : current === 'near' ? 22 : 20;
  const dx = position.x - focus.x, dz = position.z - focus.z;
  return dx * dx + dz * dz >= limit * limit ? 'far' : 'near';
}
