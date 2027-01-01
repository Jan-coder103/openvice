import './pause-menu.css';
import type { AudioChannel, AudioSettings } from '../audio/settings.ts';
import { parseQualityTier, qualityLabel, QUALITY_TIERS } from '../quality/index.ts';
import type { QualityTier } from '../quality/index.ts';
import { createPlayListLoader } from './play-list.ts';
import type { PlayEntry, PlayListState } from './play-list.ts';

export type { PlayEntry };

export type PauseSettings = AudioSettings;
type Screen = 'pause' | 'settings' | 'reset';

interface PauseMenuOptions {
  readonly version: string;
  readonly settings: PauseSettings;
  readonly quality: QualityTier;
  readonly puddleReflections: boolean;
  readonly wireframeView: boolean;
  readonly resetEnabled: boolean;
  onPause(paused: boolean): void;
  onExit(): void;
  onStart(): void;
  /** F147: saved-map Play entries; the original world is menu-owned. */
  playEntries?(): Promise<readonly PlayEntry[]>;
  onPlayCity?(id: string): void;
  onEditCity?(): void;
  onTestModes?(): void;
  testModesOpen?(): boolean;
  onQuality(tier: QualityTier): void;
  onPuddleReflections(enabled: boolean): void;
  onWireframeView(enabled: boolean): void;
  onSettings(settings: PauseSettings): void;
  onReset(): void;
  blocked(): boolean;
}

/** One native modal owns Escape and focus; gameplay and persistence remain root-owned. */
export function createPauseMenu(host: HTMLElement, options: PauseMenuOptions) {
  const page = host.ownerDocument;
  const keys = page.defaultView;
  const modal = page.createElement('dialog');
  modal.className = 'pause-menu';
  modal.setAttribute('aria-labelledby', 'pause-menu-heading');
  const heading = page.createElement('h2');
  heading.id = 'pause-menu-heading';
  const actions = page.createElement('div');
  actions.className = 'pause-menu__actions';
  const settings = page.createElement('div');
  settings.className = 'pause-menu__actions';
  const confirm = page.createElement('div');
  confirm.className = 'pause-menu__actions';
  const titleScreen = page.createElement('section');
  titleScreen.className = 'pause-menu__title';
  titleScreen.setAttribute('aria-labelledby', 'openvice-title-heading');
  titleScreen.hidden = true;
  const title = page.createElement('h2');
  title.id = 'openvice-title-heading';
  title.textContent = 'OpenVice';

  let current = options.settings;
  let screen: Screen = 'pause';
  let disposed = false;

  function button(label: string, handler: () => void): HTMLButtonElement {
    const element = page.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.addEventListener('click', handler);
    return element;
  }

  function close(): void {
    if (!modal.open) return;
    modal.close();
    options.onPause(false);
  }

  function showTitle(): void {
    close();
    if (disposed) return;
    playLoader.close();
    playList.hidden = true;
    if (!titleScreen.hidden) return;
    titleScreen.hidden = false;
    start.focus();
  }

  function screenTo(next: Screen): void {
    screen = next;
    heading.textContent = next === 'pause' ? 'Paused' : next === 'settings' ? 'Settings' : 'Reset progress?';
    actions.hidden = next !== 'pause';
    settings.hidden = next !== 'settings';
    confirm.hidden = next !== 'reset';
    if (modal.open) (next === 'pause' ? resume : next === 'settings' ? volume : cancel).focus();
  }

  const resume = button('Resume', close);
  const exit = button('Exit', () => {
    showTitle();
    options.onExit();
  });
  const settingsButton = button('Settings', () => screenTo('settings'));
  const testModes = options.onTestModes ? button('Test modes', options.onTestModes) : null;
  const titleTestModes = options.onTestModes ? button('Test modes', options.onTestModes) : null;
  const playList = page.createElement('div');
  playList.className = 'pause-menu__play-list';
  playList.hidden = true;
  playList.setAttribute('aria-label', 'Choose a world to play');
  const start = button(options.playEntries ? 'Play' : 'Start game', () => {
    if (!options.playEntries) { options.onStart(); return; }
    showPlayList();
  });
  start.title = 'Play the original island or a saved map';
  const customList = page.createElement('div');
  customList.className = 'pause-menu__play-custom';
  function renderCustom(state: PlayListState): void {
    customList.replaceChildren();
    if (state.kind === 'loading') {
      const loading = page.createElement('p');
      loading.textContent = 'Loading saved maps\u2026';
      customList.append(loading);
      return;
    }
    if (state.kind === 'error') {
      const failed = page.createElement('p');
      failed.textContent = 'Saved maps could not be loaded: '
        + (state.error instanceof Error ? state.error.message : String(state.error));
      const retry = button('Retry saved maps', () => { void playLoader.open(); });
      customList.append(failed, retry);
      return;
    }
    for (const entry of state.entries) {
      const item = button(entry.name, () => {
        playLoader.close();
        playList.hidden = true;
        options.onPlayCity?.(entry.id);
      });
      const detail = page.createElement('small');
      detail.textContent = entry.reason ? entry.detail + ' \u00b7 ' + entry.reason : entry.detail;
      item.append(detail);
      item.disabled = !!entry.disabled;
      customList.append(item);
    }
    if (!state.entries.length) {
      const empty = page.createElement('p');
      empty.textContent = 'No saved maps yet. Build one in the City editor.';
      customList.append(empty);
    }
  }
  const playLoader = createPlayListLoader(
    () => options.playEntries?.() ?? Promise.resolve([]), renderCustom);
  function showPlayList(): void {
    playList.hidden = false;
    playList.replaceChildren();
    // Original world first, synchronously and always enabled: city
    // storage loading/failure only affects the custom entries below.
    const original = button('Original island', () => {
      playLoader.close();
      playList.hidden = true;
      options.onStart();
    });
    const originalDetail = page.createElement('small');
    originalDetail.textContent = 'The authored world';
    original.append(originalDetail);
    const backToTitle = button('Back', () => {
      playLoader.close();
      playList.hidden = true;
      start.focus();
    });
    playList.append(original, customList, backToTitle);
    original.focus();
    void playLoader.open();
  }
  const cityEditor = options.onEditCity ? button('City editor (3D)', options.onEditCity) : null;
  const titleNotice = page.createElement('p'); titleNotice.setAttribute('role','status'); titleNotice.hidden = true;
  if (cityEditor && !options.playEntries) {
    const original = page.createElement('small');original.textContent='Original island';
    original.setAttribute('aria-hidden','true');
    start.append(original);
  }

  const qualityLabelElement = page.createElement('label');
  qualityLabelElement.className = 'pause-menu__quality';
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

  const reflectionsLabel = page.createElement('label');
  reflectionsLabel.className = 'pause-menu__toggle';
  const reflections = page.createElement('input');
  reflections.type = 'checkbox';
  reflections.checked = options.puddleReflections;
  reflections.setAttribute('aria-describedby', 'pause-menu-reflections-help');
  reflections.addEventListener('change', () => options.onPuddleReflections(reflections.checked));
  reflectionsLabel.append(reflections, 'Puddle reflections');
  const reflectionsHelp = page.createElement('small');
  reflectionsHelp.id = 'pause-menu-reflections-help';
  reflectionsHelp.textContent = 'Screen-space reflections on High with WebGPU. Puddles keep their simpler sky reflections when off.';

  const wireframeLabel = page.createElement('label');
  wireframeLabel.className = 'pause-menu__toggle';
  const wireframe = page.createElement('input');
  wireframe.type = 'checkbox';
  wireframe.checked = options.wireframeView;
  wireframe.setAttribute('aria-describedby', 'pause-menu-wireframe-help');
  wireframe.addEventListener('change', () => options.onWireframeView(wireframe.checked));
  wireframeLabel.append(wireframe, 'Wireframe view (V)');
  const wireframeHelp = page.createElement('small');
  wireframeHelp.id = 'pause-menu-wireframe-help';
  wireframeHelp.textContent = 'Every triangle as a dark wireframe over grey faces shaded only by light and shadow. No colors or textures; HUD stays normal.';

  const volumeLabel = page.createElement('label');
  volumeLabel.className = 'pause-menu__volume';
  volumeLabel.textContent = 'Volume';
  const volume = page.createElement('input');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '1';
  volume.step = '.01';
  volume.addEventListener('input', () => update({ ...current, volume: volume.valueAsNumber }));
  volumeLabel.append(volume);
  const categoryControls = new Map<AudioChannel, HTMLInputElement>();
  const categoryLabels: Record<AudioChannel, string> = {
    footsteps: 'Footsteps', engines: 'Engines', siren: 'Siren', shots: 'Gunshots',
  };
  const categoryRows = (Object.keys(categoryLabels) as AudioChannel[]).map(channel => {
    const label = page.createElement('label');
    label.className = 'pause-menu__volume';
    label.textContent = categoryLabels[channel];
    const slider = page.createElement('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '1'; slider.step = '.01';
    slider.addEventListener('input', () => update({ ...current,
      channels: { ...current.channels, [channel]: slider.valueAsNumber } }));
    label.append(slider);
    categoryControls.set(channel, slider);
    return label;
  });
  const mute = button('Mute', () => update({ ...current, muted: !current.muted }));
  const version = page.createElement('p');
  version.className = 'pause-menu__version';
  version.textContent = 'Version ' + options.version;
  const reset = button('Reset progress', () => screenTo('reset'));
  reset.className = 'pause-menu__danger';
  reset.disabled = !options.resetEnabled;
  const storageStatus = page.createElement('p');
  storageStatus.className = 'pause-menu__storage';
  storageStatus.setAttribute('role','status');
  storageStatus.hidden = true;
  const back = button('Back', () => screenTo('pause'));
  const warning = page.createElement('p');
  warning.textContent = 'This permanently deletes the saved game in this browser. Your settings will stay.';
  const cancel = button('Cancel', () => screenTo('settings'));
  const deleteProgress = button('Delete progress', () => {
    if (screen !== 'reset') return;
    screenTo('settings');
    options.onReset();
  });
  deleteProgress.className = 'pause-menu__danger';

  function sync(next: PauseSettings): void {
    current = { ...next };
    volume.value = String(next.volume);
    for (const [channel, slider] of categoryControls) slider.value = String(next.channels[channel]);
    mute.setAttribute('aria-pressed', String(next.muted));
  }

  function update(next: PauseSettings): void {
    sync(next);
    options.onSettings(current);
  }

  const goBack = (): void => {
    if (screen === 'reset') screenTo('settings');
    else if (screen === 'settings') screenTo('pause');
    else close();
  };
  const cancelNative = (event: Event): void => {
    event.preventDefault();
    goBack();
  };
  function open(): void {
    if (disposed || modal.open || !titleScreen.hidden || options.blocked()) return;
    screenTo('pause');
    modal.showModal();
    resume.focus();
    options.onPause(true);
  }
  const keydown = (event: KeyboardEvent): void => {
    if (disposed || options.testModesOpen?.() || event.defaultPrevented || event.isComposing || event.key !== 'Escape') return;
    if (!modal.open && (!titleScreen.hidden || options.blocked())) return;
    event.preventDefault();
    if (event.repeat) return;
    if (modal.open) goBack();
    else open();
  };

  sync(current);
  actions.append(resume, exit, settingsButton);
  if (testModes) actions.append(testModes);
  settings.append(qualityLabelElement, reflectionsLabel, reflectionsHelp, wireframeLabel, wireframeHelp, volumeLabel, ...categoryRows, mute, version, storageStatus, reset, back);
  confirm.append(warning, cancel, deleteProgress);
  modal.append(heading, actions, settings, confirm);
  titleScreen.append(title, start, playList);
  if (cityEditor) titleScreen.append(cityEditor);
  if (titleTestModes) titleScreen.append(titleTestModes);
  titleScreen.append(titleNotice);
  screenTo('pause');
  host.append(modal, titleScreen);
  modal.addEventListener('cancel', cancelNative);
  keys?.addEventListener('keydown', keydown, true);

  return {
    sync,
    syncWireframe(enabled: boolean) { wireframe.checked = enabled; },
    open,
    showStorageStatus(text: string) {
      if (storageStatus.textContent !== text) storageStatus.textContent = text;
      storageStatus.hidden = !text;
    },
    close,
    showTitle,
    showTitleNotice(message = '') { titleNotice.textContent=message; titleNotice.hidden=!message; },
    hideTitle() { titleScreen.hidden = true; },
    isOpen: () => modal.open,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      playLoader.close();
      keys?.removeEventListener('keydown', keydown, true);
      modal.removeEventListener('cancel', cancelNative);
      close();
      modal.remove();
      titleScreen.remove();
    },
  };
}
