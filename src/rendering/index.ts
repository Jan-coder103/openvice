import { REVISION, WebGPURenderer } from 'three/webgpu';

/** Checks the package API only; GPU context and scene ownership arrive in F005. */
export function checkRenderingDependency(): string {
  if (typeof WebGPURenderer !== 'function') {
    throw new Error('Three.js WebGPURenderer export is unavailable.');
  }
  return REVISION;
}
