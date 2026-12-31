import type { QualityTier } from '../quality/index.ts';
import type { AssetRegistry } from '../assets/index.ts';
import type { SavedAudio } from '../gameplay/local-save.ts';
import { loadIsland } from './map.ts';
import type { MapStorage } from './map.ts';
import type { CityDocument } from './city.ts';
import type { CityProgressStore } from './city-progress.ts';

export interface CityPlaySettings {
  audio: SavedAudio; quality: QualityTier;
  puddleReflections: boolean; wireframe: boolean;
  onSettings(settings: SavedAudio): void;
  onQuality(tier: QualityTier): void;
  onPuddleReflections(enabled: boolean): void;
  onWireframe(enabled: boolean): void;
}

type Options = { host: HTMLElement; assets(): AssetRegistry; storage(): MapStorage | null; inspect: boolean; touch: boolean;
  forceWebGL: boolean; quality(): QualityTier; title(message?: string): void };

/** City Editor 2.0 owns authoring; F147 menu Play owns the full-game
 * custom-map session. Both share one lifecycle slot so transitions
 * (original -> custom -> editor -> original) dispose and roll back the
 * same way; only persistence/return policy differs. Old localStorage v1
 * maps remain read-only migration sources. */
export function createMapModes(options: Options) {
  let active = false, version = 0;
  let session: { dispose(): void | Promise<void> } | undefined;
  const originalChrome = options.host.ownerDocument.querySelectorAll<HTMLElement>('#game-notice, #developer-menu');
  function mark(enabled: boolean) {
    for (const element of originalChrome) element.classList.toggle('map-mode-hidden', enabled);
  }
  async function close() {
    version++; active = false; mark(false);
    const previous = session; session = undefined; await previous?.dispose();
  }
  async function goTitle() {
    try { await close(); options.title(); }
    catch (error) { options.title(String(error)); }
  }
  async function city() {
    const pending = close(), token = ++version; active = true; mark(true);
    try {
      await pending;
      const { openCityEditor } = await import('./city-editor.ts');
      if (token !== version) return;
      session = openCityEditor(options.host, { assets: options.assets(), forceWebGL: options.forceWebGL, quality: options.quality(),
        inspect: options.inspect, touch: options.touch, legacyDraft: () => loadIsland(options.storage()), exit() { void goTitle(); } });
    } catch (error) { if (token === version) { await close(); options.title(String(error)); } }
  }
  /** F147: play a saved map from the main menu, progress persisted. */
  async function play(doc: CityDocument, progressStore: CityProgressStore | null, settings: CityPlaySettings) {
    const pending = close(), token = ++version; active = true; mark(true);
    try {
      await pending;
      const { playCity } = await import('./city-play.ts');
      if (token !== version) return;
      session = await playCity({
        host: options.host, assets: options.assets(), doc,
        forceWebGL: options.forceWebGL, inspect: options.inspect,
        touch: options.touch, quality: options.quality(),
        mode: 'menu', progressStore, settings, exitLabel: 'Exit to title',
        exit() { void goTitle(); },
        onError(error) { if (token === version) { void close().finally(() => options.title(String(error))); } },
      });
      if (token !== version) { await session.dispose(); session = undefined; }
    } catch (error) {
      // Failed load rolls back to the title/menu, progress untouched.
      if (token === version) { await close(); options.title('This map could not be played: ' + String(error)); }
    }
  }
  return { city, play, active: () => active, close };
}
