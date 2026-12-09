import type { DependencyVersions } from '../core/index';

export { buildMinimapImage, createMinimap } from './minimap.ts';
export interface StartupView {
  showReady(versions: DependencyVersions): void;
  showFailure(): void;
  showBackendSmokeResult(detail: string, passed: boolean): void;
  showAssetRegistryReady(count: number): void;
  showSceneState(state: 'starting' | 'running' | 'stopped' | 'failed', backend?: string): void;
  showSceneDiagnostics(detail: string): void;
  bindSceneControls(start: () => void, stop: () => void): () => void;
}

/** Borrows the HTML status element; no listeners or disposable resources are created. */
export function createStartupView(status: HTMLElement): StartupView {
  return {
    showReady(versions) {
      status.dataset.state = 'ready';
      status.textContent = `Dependencies ready · Three.js r${versions.rendering} · Rapier ${versions.physics}`;
    },
    showFailure() {
      status.dataset.state = 'error';
      status.textContent = 'Startup failed. Reload the page or check the browser console.';
    },
    showBackendSmokeResult(detail, passed) {
      const output = document.createElement('output');
      output.id = 'backend-smoke';
      output.textContent = detail;
      output.dataset.state = passed ? 'passed' : 'failed';
      status.after(output);
    },
    showAssetRegistryReady(count) {
      const output = document.createElement('p');
      output.id = 'asset-status';
      output.textContent = `Asset registry ready · ${count} reviewed models`;
      status.after(output);
    },
    showSceneState(state, backend) {
      const output = document.querySelector<HTMLElement>('#scene-status');
      const start = document.querySelector<HTMLButtonElement>('#start-scene');
      const stop = document.querySelector<HTMLButtonElement>('#stop-scene');
      if (!output || !start || !stop) return;
      const notice = document.querySelector<HTMLElement>('#game-notice');
      if (notice) {
        notice.hidden = state === 'running';
        notice.textContent = state === 'starting' ? 'Starting scene…'
          : state === 'stopped' ? 'Scene stopped. Open Developer tools to restart.'
          : state === 'failed' ? 'Scene unavailable. Open Developer tools for details.' : '';
      }
      if (state === 'failed') {
        const menu = document.querySelector<HTMLDetailsElement>('#developer-menu');
        if (menu) menu.open = true;
      }
      output.dataset.state = state;
      output.dataset.backend = backend ?? '';
      const startupFailed = status.dataset.state === 'error';
      output.textContent = state === 'running' ? `Scene running · ${backend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}`
        : state === 'starting' ? 'Starting scene…' : state === 'stopped' ? 'Scene stopped.'
          : startupFailed ? 'Scene unavailable. Reload the page to retry.'
            : 'Scene unavailable. Restart the scene to retry.';
      start.disabled = startupFailed || state === 'running' || state === 'starting';
      stop.disabled = state === 'stopped' || state === 'failed';
    },
    showSceneDiagnostics(detail) {
      let output = document.querySelector<HTMLOutputElement>('#scene-diagnostics');
      if (!output) {
        output = document.createElement('output');
        output.id = 'scene-diagnostics';
        status.after(output);
      }
      output.textContent = detail;
    },
    bindSceneControls(start, stop) {
      const startButton = document.querySelector('#start-scene');
      const stopButton = document.querySelector('#stop-scene');
      startButton?.addEventListener('click', start);
      stopButton?.addEventListener('click', stop);
      return () => {
        startButton?.removeEventListener('click', start);
        stopButton?.removeEventListener('click', stop);
      };
    },
  };
}
