import RAPIER from '@dimforge/rapier3d-compat';

/** Initializes shared WASM only; physics worlds and their cleanup arrive in F006. */
export async function initializePhysicsDependency(): Promise<string> {
  await RAPIER.init();
  return RAPIER.version();
}
