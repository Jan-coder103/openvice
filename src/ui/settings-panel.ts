import './settings-panel.css';
import { AUDIO_CHANNELS } from '../audio/settings.ts';
import type { AudioChannel, AudioSettings } from '../audio/settings.ts';
import { parseQualityTier, qualityLabel, QUALITY_TIERS } from '../quality/index.ts';
import type { QualityTier } from '../quality/index.ts';

export interface SettingsPanelState {
  readonly audio: AudioSettings;
  readonly quality: QualityTier;
  readonly puddleReflections: boolean;
  readonly wireframeView: boolean;
}

interface SettingsPanelOptions extends SettingsPanelState {
  onQuality(tier: QualityTier): void;
  onPuddleReflections(enabled: boolean): void;
  onWireframeView(enabled: boolean): void;
  onSettings(settings: AudioSettings): void;
}

const CATEGORY_LABELS: Record<AudioChannel, string> = {
  footsteps: 'Footsteps', engines: 'Engines', siren: 'Siren', shots: 'Gunshots',
};

// Both pause shells can be mounted at once (title/original + city play),
// so the help-text ids referenced by aria-describedby must be unique.
let nextPanelId = 0;

/**
 * The one settings panel for both runtimes (D-203): quality, puddle
 * reflections, wireframe, master/category volume (0-1, step .01) and
 * mute live here with a single set of labels; the shells own only
 * their pause/title framing and append shell-specific extras (reset,
 * progress warning, version) into `slot`. Callbacks fire on user
 * edits; `sync` pushes external state in without firing them.
 */
export function createSettingsPanel(page: Document, options: SettingsPanelOptions) {
  const id = ++nextPanelId;
  const element = page.createElement('div');
  element.className = 'settings-panel';
  let current: AudioSettings = { ...options.audio, channels: { ...options.audio.channels } };

  const qualityLabelElement = page.createElement('label');
  qualityLabelElement.className = 'settings-panel__quality';
  qualityLabelElement.textContent = 'Graphics quality';
  const quality = page.createElement('select');
  for (const tier of QUALITY_TIERS) {
    const option = page.createElement('option');
    option.value = tier;
    option.textContent = qualityLabel(tier);
    quality.append(option);
  }
  quality.value = options.quality;
  quality.addEventListener('change', () => {
    const next = parseQualityTier(quality.value);
    if (next) options.onQuality(next);
  });
  qualityLabelElement.append(quality);

  function toggle(labelText: string, checked: boolean, helpText: string,
      onChange: (enabled: boolean) => void) {
    const label = page.createElement('label');
    label.className = 'settings-panel__toggle';
    const input = page.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    const help = page.createElement('small');
    help.className = 'settings-panel__help';
    help.id = 'settings-panel-help-' + id + '-' + labelText.toLowerCase().replace(/[^a-z]+/g, '-');
    help.textContent = helpText;
    input.setAttribute('aria-describedby', help.id);
    input.addEventListener('change', () => onChange(input.checked));
    label.append(input, labelText);
    return { label, input, help };
  }

  const reflections = toggle('Puddle reflections', options.puddleReflections,
    'Screen-space reflections on High with WebGPU. Puddles keep their simpler sky reflections when off.',
    enabled => options.onPuddleReflections(enabled));
  const wireframe = toggle('Wireframe view (V)', options.wireframeView,
    'Every triangle as a dark wireframe over grey faces shaded only by light and shadow. No colors or textures; HUD stays normal.',
    enabled => options.onWireframeView(enabled));

  function update(next: AudioSettings): void {
    sync({ audio: next });
    options.onSettings(current);
  }

  function slider(labelText: string, onInput: (value: number) => void) {
    const label = page.createElement('label');
    label.className = 'settings-panel__volume';
    label.textContent = labelText;
    const input = page.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '1';
    input.step = '.01';
    input.addEventListener('input', () => onInput(input.valueAsNumber));
    label.append(input);
    return { label, input };
  }

  const volume = slider('Volume',
    value => update({ ...current, volume: value }));
  const categoryControls = new Map<AudioChannel, HTMLInputElement>();
  const categoryRows = AUDIO_CHANNELS.map(channel => {
    const row = slider(CATEGORY_LABELS[channel], value => update({ ...current,
      channels: { ...current.channels, [channel]: value } }));
    categoryControls.set(channel, row.input);
    return row.label;
  });

  const mute = page.createElement('button');
  mute.type = 'button';
  mute.textContent = 'Mute';
  mute.addEventListener('click', () => update({ ...current, muted: !current.muted }));

  const slot = page.createElement('div');
  slot.className = 'settings-panel__slot';

  element.append(qualityLabelElement, reflections.label, reflections.help,
    wireframe.label, wireframe.help, volume.label, ...categoryRows, mute, slot);

  function sync(next: Partial<SettingsPanelState>): void {
    if (next.quality !== undefined) quality.value = next.quality;
    if (next.puddleReflections !== undefined) reflections.input.checked = next.puddleReflections;
    if (next.wireframeView !== undefined) wireframe.input.checked = next.wireframeView;
    if (next.audio !== undefined) {
      current = { ...next.audio, channels: { ...next.audio.channels } };
      volume.input.value = String(current.volume);
      for (const [channel, input] of categoryControls)
        input.value = String(current.channels[channel]);
      mute.setAttribute('aria-pressed', String(current.muted));
    }
  }

  sync(options);

  return {
    element,
    slot,
    sync,
    focusInitial(): void { volume.input.focus(); },
  };
}
