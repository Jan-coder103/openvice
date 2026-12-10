import type { HealthSnapshot } from '../player/health.ts';
import './health.css';

/** F053: noninteractive readout nested in the existing responsive minimap shell. */
export function createHealthView(host: HTMLElement) {
  const panel = document.createElement('div');
  panel.className = 'game-health';
  panel.id = 'game-health';
  panel.setAttribute('role', 'meter');
  panel.setAttribute('aria-label', 'Health');
  panel.setAttribute('aria-valuemin', '0');
  const label = document.createElement('span');
  label.className = 'game-health__label';
  label.textContent = 'HP';
  const track = document.createElement('span');
  track.className = 'game-health__track';
  const fill = document.createElement('span');
  fill.className = 'game-health__fill';
  track.append(fill);
  const number = document.createElement('span');
  number.className = 'game-health__number';
  for (const element of [label, track, number]) element.setAttribute('aria-hidden', 'true');
  panel.append(label, track, number);
  const shell = host.querySelector('.game-minimap-shell');
  (shell ?? host).append(panel);
  if (!shell) panel.classList.add('game-health--standalone');
  let previous: HealthSnapshot | undefined;
  return {
    update(snapshot: HealthSnapshot): void {
      if (previous?.current === snapshot.current && previous.max === snapshot.max) return;
      previous = snapshot;
      const ratio = snapshot.max > 0 ? Math.max(0, Math.min(1, snapshot.current / snapshot.max)) : 0;
      panel.style.setProperty('--health-ratio', String(ratio));
      panel.dataset.low = String(ratio <= .25);
      panel.setAttribute('aria-valuemax', String(snapshot.max));
      panel.setAttribute('aria-valuenow', String(snapshot.current));
      number.textContent = String(Math.ceil(snapshot.current));
    },
    dispose(): void { panel.remove(); },
  };
}
