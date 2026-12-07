import type { PhysicsPose, GroundDirections, SceneBox } from '../core/index';
import {
  REVISION, WebGPURenderer, WebGPUBackend, WebGLBackend, Scene,
  OrthographicCamera, Mesh, PlaneGeometry, MeshBasicMaterial, RenderTarget,
  UnsignedByteType, Vector3, CapsuleGeometry,
  PerspectiveCamera, BoxGeometry, MeshStandardMaterial, Color, HemisphereLight, DirectionalLight,
} from 'three/webgpu';

/** Default startup checks the package API; persistent scene ownership arrives in F005. */
export function checkRenderingDependency(): string {
  if (typeof WebGPURenderer !== 'function') {
    throw new Error('Three.js WebGPURenderer export is unavailable.');
  }
  return REVISION;
}

export interface MainSceneSnapshot {
  readonly backend: 'webgpu' | 'webgl2';
  readonly frames: number;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly gpuBytes: number;
  readonly disposed: boolean;
}

export interface MainScene {
  readonly backend: 'webgpu' | 'webgl2';
  renderFrame(markerPose?: PhysicsPose, playerPose?: PhysicsPose): void;
  getGroundDirections(): GroundDirections;
  getSnapshot(): MainSceneSnapshot;
  dispose(): Promise<void>;
}

/** R001/R003/R010/R061: the persistent main scene; owns all its graphics resources. */
export async function createMainScene(
  host: HTMLElement,
  options: { readonly forceWebGL?: boolean; readonly onError: (error: unknown) => void;
    readonly obstacles?: readonly SceneBox[];
    readonly player?: SceneBox },
): Promise<MainScene> {
  const renderer = new WebGPURenderer({ forceWebGL: options.forceWebGL ?? false, antialias: true });
  const scene = new Scene();
  scene.background = new Color('#b5dce2');
  // Temporary composition, not the F014 island or final F009 walking-camera tuning.
  const camera = new PerspectiveCamera(35, 1, 0.1, 300);
  camera.position.set(28, 38, 28);
  camera.lookAt(0, 0, 0);
  const groundGeometry = new PlaneGeometry(80, 80);
  const markerGeometry = new BoxGeometry(3, 3, 3);
  const groundMaterial = new MeshStandardMaterial({ color: '#78a981', roughness: 1 });
  const markerMaterial = new MeshStandardMaterial({ color: '#ed9279', roughness: 0.8 });
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  const marker = new Mesh(markerGeometry, markerMaterial);
  marker.position.y = 8;
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(15, 30, 10);
  scene.add(ground, marker, sun, new HemisphereLight(0xe4f6ff, 0x51684d, 2));
  const obstacleGeometry = new BoxGeometry(1, 1, 1);
  const obstacleMaterial = new MeshStandardMaterial({ color: '#b5a58b', roughness: 1 });
  for (const box of options.obstacles ?? []) {
    const mesh = new Mesh(obstacleGeometry, obstacleMaterial);
    mesh.position.set(box.position.x, box.position.y, box.position.z);
    mesh.scale.set(box.halfExtents.x * 2, box.halfExtents.y * 2, box.halfExtents.z * 2);
    scene.add(mesh);
  }
  const playerGeometry = options.player ? new CapsuleGeometry(options.player.halfExtents.x, (options.player.halfExtents.y - options.player.halfExtents.x) * 2, 4, 8) : undefined;
  const playerMaterial = new MeshStandardMaterial({ color: '#285dce', roughness: 0.8 });
  const player = playerGeometry ? new Mesh(playerGeometry, playerMaterial) : undefined;
  if (player && options.player) {
    player.position.set(options.player.position.x, options.player.position.y, options.player.position.z);
    scene.add(player);
  }
  const forward = camera.getWorldDirection(new Vector3());
  const length = Math.hypot(forward.x, forward.z);
  const groundDirections: GroundDirections = { right: { x: -forward.z / length, z: forward.x / length },
    up: { x: forward.x / length, z: forward.z / length } };
  let initialized = false;
  let disposed = false;
  let disposal: Promise<void> | undefined;
  let observer: ResizeObserver | undefined;
  let frames = 0;
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  const resize = (): void => {
    if (disposed) return;
    const rect = host.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    pixelRatio = window.devicePixelRatio || 1;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const contextLost = (): void => {
    if (!disposed) options.onError(new Error('Graphics context lost. Restart the scene to retry.'));
  };
  const dispose = (): Promise<void> => {
    if (disposal) return disposal;
    disposed = true;
    observer?.disconnect();
    window.removeEventListener('resize', resize);
    scene.clear();
    obstacleGeometry.dispose();
    obstacleMaterial.dispose();
    playerGeometry?.dispose();
    playerMaterial.dispose();
    groundGeometry.dispose();
    markerGeometry.dispose();
    groundMaterial.dispose();
    markerMaterial.dispose();
    disposal = (async () => {
      try {
        if (initialized) await renderer.dispose();
        else {
          const backend = renderer.backend as typeof renderer.backend & { dispose(): Promise<void> };
          try { await backend.dispose(); }
          catch { /* Preserve failed initialization when engine cleanup internals are unset. */ }
        }
      } finally { renderer.domElement.remove(); }
    })();
    return disposal;
  };
  try {
    await renderer.init();
    initialized = true;
    const backend = renderer.backend instanceof WebGPUBackend ? 'webgpu'
      : renderer.backend instanceof WebGLBackend ? 'webgl2' : undefined;
    if (!backend) throw new Error('Unexpected main scene backend.');
    renderer.domElement.setAttribute('aria-label', 'Main world view');
    renderer.onDeviceLost = contextLost;
    host.append(renderer.domElement);
    resize();
    observer = new ResizeObserver(resize);
    observer.observe(host);
    window.addEventListener('resize', resize);
    const renderFrame = (markerPose?: PhysicsPose, playerPose?: PhysicsPose): void => {
      if (disposed) return;
      if (markerPose) {
        marker.position.set(markerPose.position.x, markerPose.position.y, markerPose.position.z);
        marker.quaternion.set(markerPose.rotation.x, markerPose.rotation.y, markerPose.rotation.z, markerPose.rotation.w);
      }
      if (player && playerPose) player.position.set(playerPose.position.x, playerPose.position.y, playerPose.position.z);
      renderer.render(scene, camera);
      frames += 1;
    };
    renderFrame();
    return {
      backend, renderFrame, dispose,
      getGroundDirections: () => ({ right: { ...groundDirections.right }, up: { ...groundDirections.up } }),
      getSnapshot: () => ({ backend, frames, width, height, pixelRatio,
        gpuBytes: renderer.info.memory.total, disposed }),
    };
  } catch (error: unknown) { await dispose(); throw error; }
}

export interface BackendSmokeResult {
  readonly backend: 'webgpu' | 'webgl2';
  readonly drawCalls: number;
  readonly pixel: readonly number[];
}

/** R024/R061: one disposable diagnostic frame in the main page, not a game loop. */
export async function smokeRenderingBackend(forceWebGL: boolean): Promise<BackendSmokeResult> {
  const renderer = new WebGPURenderer({ forceWebGL, antialias: false });
  renderer.info.autoReset = false;
  const geometry = new PlaneGeometry(2, 2);
  const material = new MeshBasicMaterial({ color: 0xff0000 });
  const target = new RenderTarget(4, 4, { type: UnsignedByteType });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 1;
  scene.add(new Mesh(geometry, material));
  let initialized = false;
  try {
    await renderer.init();
    initialized = true;
    renderer.setSize(4, 4);
    renderer.setRenderTarget(target);
    await renderer.renderAsync(scene, camera);
    const pixel = await renderer.readRenderTargetPixelsAsync(target, 2, 2, 1, 1);
    const backend = renderer.backend instanceof WebGPUBackend ? 'webgpu'
      : renderer.backend instanceof WebGLBackend ? 'webgl2' : undefined;
    if (!backend) throw new Error('Unexpected renderer backend.');
    return { backend, drawCalls: renderer.info.render.drawCalls, pixel: Array.from(pixel) };
  } finally {
    scene.clear();
    geometry.dispose();
    material.dispose();
    target.dispose();
    // Three.js dispose() rethrows a rejected init promise. Dispose its backend directly
    // on that path so a failed capability probe also releases partial resources.
    if (initialized) await renderer.dispose();
    else {
      // @types/three 0.187.0 omits the implemented backend disposal method.
      const backend = renderer.backend as typeof renderer.backend & { dispose(): Promise<void> };
      try { await backend.dispose(); }
      catch { /* Failed init can leave Three.js disposal internals unset; retain the init error. */ }
    }
    renderer.domElement.remove();
  }
}
