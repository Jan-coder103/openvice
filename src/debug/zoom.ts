
export const DEFAULT_CAMERA_ZOOM = 100;
export const CAMERA_ZOOM_STEP = 5;
const MIN_CAMERA_ZOOM = 70;
const MAX_CAMERA_ZOOM = 160;

/** One outdoor session; this is a test control, not a save setting. */
export function createCameraZoomControls(host: HTMLElement) {
  const page = host.ownerDocument;
  const hud = page.createElement('div');
  hud.className = 'game-debug-zoom';
  hud.setAttribute('role', 'group');
  hud.setAttribute('aria-label', 'Camera zoom');
  hud.hidden = true;
  const level = page.createElement('output');
  level.setAttribute('aria-label', 'Zoom level');
  const button = (text: string, label: string) => {
    const control = page.createElement('button');
    control.type = 'button';
    control.textContent = text;
    control.setAttribute('aria-label', label);
    return control;
  };
  const closer = button('▲', 'Zoom in'), farther = button('▼', 'Zoom out');
  hud.append(level, closer, farther);
  host.append(hud);
  let percent = DEFAULT_CAMERA_ZOOM, enabled = false, limited = false;
  function refresh() {
    level.value = `${percent}%`;
    hud.title = limited ? 'Terrain budget reached at this view' : 'Manual lens calibration (100% reference)';
    hud.dataset.limited = String(limited);
    closer.disabled = percent >= MAX_CAMERA_ZOOM;
    farther.disabled = percent <= MIN_CAMERA_ZOOM;
  }
  const zoomIn = () => { percent = Math.min(MAX_CAMERA_ZOOM, percent + CAMERA_ZOOM_STEP); limited = false; refresh(); };
  const zoomOut = () => { percent = Math.max(MIN_CAMERA_ZOOM, percent - CAMERA_ZOOM_STEP); limited = false; refresh(); };
  closer.addEventListener('click', zoomIn);
  farther.addEventListener('click', zoomOut);
  refresh();
  return {
    setEnabled(next: boolean) {
      enabled = next;
      hud.hidden = !next;
      if (!next) { percent = DEFAULT_CAMERA_ZOOM; limited = false; }
      refresh();
    },
    percent: () => enabled ? percent : undefined,
    limit(next: number) {
      if (!enabled || next <= percent) return;
      percent = next;
      limited = true;
      refresh();
    },
    dispose() {
      closer.removeEventListener('click', zoomIn);
      farther.removeEventListener('click', zoomOut);
      hud.remove();
    },
  };
}

/** For a wider-than-default view, stop at the first fixture that the current
 * terrain budget accepts. Never choose a different normal-play default. */
export function fitDebugZoom<T>(requested: number, sample: (percent: number) => T, fits: (sample: T) => boolean) {
  let percent = requested, value = sample(percent);
  while (percent < DEFAULT_CAMERA_ZOOM && !fits(value)) {
    percent = Math.min(DEFAULT_CAMERA_ZOOM, percent + CAMERA_ZOOM_STEP);
    value = sample(percent);
  }
  return { percent, value };
}
