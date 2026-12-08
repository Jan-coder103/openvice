import { parseQualityMode } from '../quality/index';
import type { QualityMode, QualityTier } from '../quality/index';

export const qualityLabel = (tier: QualityTier): string => tier[0]!.toUpperCase() + tier.slice(1);

export function createQualityView(host: HTMLElement, mode: QualityMode, setMode: (mode: QualityMode) => void) {
  const page = host.ownerDocument;
  const label = page.createElement('label');
  label.className = 'quality-control';
  label.textContent = 'Graphics quality ';
  const select = page.createElement('select');
  for (const [value, text] of [['auto', 'Auto'], ['high', 'High'], ['balanced', 'Balanced'], ['low', 'Low']]) {
    const option = page.createElement('option');
    option.value = value!;
    option.textContent = text!;
    select.append(option);
  }
  select.value = mode;
  const state = page.createElement('output');
  state.id = 'graphics-quality';
  state.setAttribute('aria-label', 'Current graphics tier');
  state.setAttribute('aria-live', 'off');
  label.append(select);
  const control = page.createElement('div');
  control.className = 'scene-quality';
  control.append(label, state);
  const change = () => { const mode = parseQualityMode(select.value); if (mode) setMode(mode); };
  select.addEventListener('change', change);
  (page.querySelector('.scene-controls') ?? host).append(control);
  return {
    update(tier: QualityTier) {
      state.dataset.tier = tier;
      state.textContent = select.value === 'auto' ? `Active: ${qualityLabel(tier)}` : '';
    },
    dispose() { select.removeEventListener('change', change); control.remove(); },
  };
}
