import { frameSummary } from '../profiling/trace.ts';

export interface DebugVisibility {
  readonly collisions: boolean;
  readonly hitboxes: boolean;
}

export interface DebugMetrics {
  readonly backend: 'webgpu' | 'webgl2';
  readonly triangles: number;
  readonly drawCalls: number;
  readonly activeTiles: number;
  readonly pendingLoads: number;
  readonly actors: number;
  readonly physicsMs: number;
  readonly quality: string;
}

/** Estimate delivered frame cadence over a short window, not JS draw time. */
export function createFrameMeter(windowMs = 250) {
  let first: number | undefined;
  let previous: number | undefined;
  let intervals = 0;
  return (time: number): { fps: number; frameMs: number } | undefined => {
    if (!Number.isFinite(time)) return;
    if (first === undefined || previous === undefined || time <= previous) {
      first = previous = time;
      intervals = 0;
      return;
    }
    previous = time;
    intervals += 1;
    const elapsed = time - first;
    if (elapsed < windowMs) return;
    const result = { fps: 1000 * intervals / elapsed, frameMs: elapsed / intervals };
    first = time;
    intervals = 0;
    return result;
  };
}

function isEditable(event: KeyboardEvent): boolean {
  return event.composedPath().some(node =>
    node instanceof Element && node.closest('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]), textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])') !== null);
}

/** R023: owns its DOM, shortcut and opt-in collision visual controls for one session. */
export function createDebugOverlay(host: HTMLElement, changeVisibility: (visibility: DebugVisibility) => void) {
  const page = host.ownerDocument;
  const target = page.defaultView;
  const button = page.createElement('button');
  button.type = 'button';
  button.textContent = 'Diagnostics (F3)';
  button.setAttribute('aria-controls', 'game-diagnostics');
  button.setAttribute('aria-expanded', 'false');
  const panel = page.createElement('aside');
  panel.id = 'game-diagnostics';
  panel.className = 'game-diagnostics';
  panel.setAttribute('aria-label', 'Game diagnostics');
  panel.hidden = true;
  const summary = page.createElement('p');
  summary.textContent = 'Waiting for frame samples…';
  const createToggle = (text: string): HTMLInputElement => {
    const label = page.createElement('label');
    const control = page.createElement('input');
    control.type = 'checkbox';
    label.append(control, text);
    panel.append(label);
    return control;
  };
  const close = page.createElement('button');
  close.type = 'button';
  close.className = 'game-diagnostics__close';
  close.textContent = 'Close diagnostics';
  panel.append(close, summary);
  const collisions = createToggle('World collision shapes');
  const hitboxes = createToggle('Actor hitboxes');
  const refreshVisibility = (): void => changeVisibility({
    collisions: !panel.hidden && collisions.checked,
    hitboxes: !panel.hidden && hitboxes.checked,
  });
  let meter = createFrameMeter();
  const recent: number[] = [];
  let previous: number | undefined;
  const toggle = (): void => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) {
      meter = createFrameMeter();
      recent.length = 0;
      previous = undefined;
      summary.textContent = 'Waiting for frame samples…';
    }
    refreshVisibility();
    if (panel.hidden && panel.contains(page.activeElement)) button.focus();
  };
  const keydown = (event: KeyboardEvent): void => {
    if (event.key !== 'F3' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey
      || event.shiftKey || event.isComposing || page.hidden || isEditable(event)) return;
    event.preventDefault();
    if (!event.repeat) toggle();
  };
  host.append(panel);
  const controls = page.querySelector('.scene-controls');
  (controls ?? host).append(button);
  button.addEventListener('click', toggle);
  close.addEventListener('click', toggle);
  panel.addEventListener('change', refreshVisibility);
  target?.addEventListener('keydown', keydown, true);
  return {
    active: () => !panel.hidden,
    mountTouchLauncher(): void {
      button.classList.add('game-debug-launcher');
      button.textContent = 'Debug';
      button.setAttribute('aria-label', 'Diagnostics (F3)');
      host.append(button);
    },
    addOption(label: string, onChange: (enabled: boolean) => void): void {
      const field = createToggle(label);
      field.addEventListener('change', () => onChange(field.checked));
    },
    addPanelContent: (element: HTMLElement) => { panel.append(element); },
    update(time: number, readMetrics: () => DebugMetrics): void {
      if (panel.hidden) return;
      if (previous !== undefined && Number.isFinite(time) && time > previous) {
        recent.push(time - previous);
        if (recent.length > 240) recent.shift();
      }
      previous = time;
      const frame = meter(time);
      if (!frame) return;
      const current = readMetrics();
      const quantiles = frameSummary(recent);
      summary.textContent = [
        `${frame.fps.toFixed(1)} FPS · ${frame.frameMs.toFixed(1)} ms/frame`,
        `Last ${quantiles.samples} intervals: P95 ${quantiles.p95} ms · P99 ${quantiles.p99} ms · max ${quantiles.max} ms`,
        `Over 16.7 ms: ${quantiles.over16_7ms} · over 33.3 ms: ${quantiles.over33_3ms}`,
        `${current.triangles} triangles · ${current.drawCalls} draw calls`,
        `${current.activeTiles} active tiles · ${current.pendingLoads} pending loads · ${current.actors} actors`,
        `${current.physicsMs.toFixed(2)} ms simulation · ${current.quality} quality · ${current.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}`,
      ].join('\n');
    },
    dispose(): void {
      target?.removeEventListener('keydown', keydown, true);
      button.removeEventListener('click', toggle);
      close.removeEventListener('click', toggle);
      panel.removeEventListener('change', refreshVisibility);
      changeVisibility({ collisions: false, hitboxes: false });
      button.remove();
      panel.remove();
    },
  };
}
