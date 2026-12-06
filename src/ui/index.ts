import type { DependencyVersions } from '../core/index';

export interface StartupView {
  showReady(versions: DependencyVersions): void;
  showFailure(): void;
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
  };
}
