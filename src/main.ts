import { initializeApplication, startFrameLoop, createSessionLifecycle } from './core/index';
import { loadAssetRegistry } from './assets/index';
import { initializePhysicsDependency } from './physics/index';
import { checkRenderingDependency, smokeRenderingBackend, createMainScene } from './rendering/index';
import { createStartupView } from './ui/index';
import './style.css';

// R032: composition root wires ports; engine implementation stays in its adapter.
async function start(): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status');
  const host = document.querySelector<HTMLElement>('#world-view');
  if (!status || !host) throw new Error('Missing application mount.');
  const view = createStartupView(status);
  const query = new URLSearchParams(location.search);
  let hidden = false;
  let destroyed = false;
  let ready = false;
  let transition = 0;
  const lifecycle = createSessionLifecycle(async () => {
    const scene = await createMainScene(host, {
      forceWebGL: query.get('backend') === 'webgl2',
      onError: failScene,
    });
    const publish = (): void => {
      if (query.get('inspect') === '1') view.showSceneDiagnostics(JSON.stringify(scene.getSnapshot()));
    };
    const loop = startFrameLoop({
      requestFrame: callback => requestAnimationFrame(callback),
      cancelFrame: id => cancelAnimationFrame(id),
      render: () => { scene.renderFrame(); publish(); },
      onError: failScene,
    });
    return {
      backend: scene.backend,
      async dispose() { loop.stop(); await scene.dispose(); publish(); },
    };
  });
  async function startScene(): Promise<void> {
    if (!ready || hidden || destroyed) return;
    const token = ++transition;
    view.showSceneState('starting');
    try {
      const session = await lifecycle.start();
      if (session && token === transition && !hidden && !destroyed) {
        view.showSceneState('running', session.backend);
      }
    } catch (error: unknown) {
      if (token === transition && !destroyed) {
        view.showSceneState('failed');
        console.error('Openvice scene failed:', error);
      }
    }
  }
  async function stopScene(): Promise<void> {
    const token = ++transition;
    try {
      await lifecycle.stop();
      if (token === transition && !destroyed) view.showSceneState('stopped');
    } catch (error: unknown) {
      if (!destroyed) view.showSceneState('failed');
      console.error('Openvice scene cleanup failed:', error);
    }
  }
  function failScene(error: unknown): void {
    const token = transition;
    console.error('Openvice rendering failed:', error);
    void stopScene().then(() => {
      if (transition === token + 1 && !destroyed) view.showSceneState('failed');
    });
  }
  const unbind = view.bindSceneControls(() => { void startScene(); }, () => { void stopScene(); });
  const pageHide = (): void => { hidden = true; void stopScene(); };
  const pageShow = (): void => { hidden = false; void startScene(); };
  window.addEventListener('pagehide', pageHide);
  window.addEventListener('pageshow', pageShow);
  import.meta.hot?.dispose(() => {
    destroyed = true;
    unbind();
    window.removeEventListener('pagehide', pageHide);
    window.removeEventListener('pageshow', pageShow);
    void lifecycle.dispose().catch(error => console.error('Openvice teardown failed:', error));
  });
  try {
    const assets = await loadAssetRegistry();
    const versions = await initializeApplication({
      checkRendering: checkRenderingDependency,
      initializePhysics: initializePhysicsDependency,
    });
    if (destroyed) return;
    ready = true;
    view.showReady(versions);
    view.showAssetRegistryReady(assets.models.length);
    await startScene();
    const smoke = query.get('smoke');
    if (!hidden && !destroyed && (smoke === 'auto' || smoke === 'webgl2')) {
      try {
        const result = await smokeRenderingBackend(smoke === 'webgl2');
        view.showBackendSmokeResult(JSON.stringify(result), true);
      } catch (error: unknown) {
        view.showBackendSmokeResult(error instanceof Error ? error.message : String(error), false);
      }
    }
  } catch (error: unknown) {
    if (!destroyed) { view.showFailure(); view.showSceneState('failed'); }
    console.error('Openvice startup failed:', error);
  }
}

void start();
