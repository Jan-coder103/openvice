import { initializeApplication } from './core/index';
import { initializePhysicsDependency } from './physics/index';
import { checkRenderingDependency } from './rendering/index';
import { createStartupView } from './ui/index';
import './style.css';

// R032: composition root wires module APIs; implementation details stay in their owners.
async function start(): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status');
  if (!status) throw new Error('Missing startup status element.');
  const view = createStartupView(status);

  try {
    const versions = await initializeApplication({
      checkRendering: checkRenderingDependency,
      initializePhysics: initializePhysicsDependency,
    });
    view.showReady(versions);
  } catch (error: unknown) {
    view.showFailure();
    console.error('Openvice startup failed:', error);
  }
}

void start();
