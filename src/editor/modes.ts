import type { QualityTier } from '../quality/index.ts';
import type { AssetRegistry } from '../assets/index.ts';
import type { SavedAudio } from '../gameplay/local-save.ts';
import { createSessionLifecycle } from '../core/index.ts';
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

type Session = { dispose(): Promise<void>; activate?: () => void };

/** City Editor 2.0 owns authoring; F147 menu Play owns the full-game
 * custom-map session. Both share one serialized lifecycle slot (the
 * core session coordinator) so transitions (original -> custom ->
 * editor -> original) dispose and roll back the same way; only
 * persistence/return policy differs. A pending creation is drained,
 * never published, when pagehide/HMR/a newer transition supersedes
 * it, and late error/context-loss callbacks from a stale session can
 * neither close nor replace the current one. Old localStorage v1
 * maps remain read-only migration sources. */
export function createMapModes(options: Options) {
  let active = false, version = 0;
  const lifecycle = createSessionLifecycle<Session>(async () => {
    throw Error('Map modes always replace with an explicit session.');
  });
  const originalChrome = options.host.ownerDocument.querySelectorAll<HTMLElement>('#game-notice, #developer-menu');
  function mark(enabled: boolean) {
    for (const element of originalChrome) element.classList.toggle('map-mode-hidden', enabled);
  }
  async function close() {
    version++; active = false; mark(false);
    await lifecycle.stop();
  }
  async function goTitle() {
    try { await close(); options.title(); }
    catch (error) { options.title(String(error)); }
  }
  /** One serialized transition; failure rolls back to the title only
   * while this transition is still the current one. */
  async function transition(create: (token: number) => Promise<Session>,
      failure: (error: unknown) => string) {
    const token = ++version;
    active = true; mark(true);
    try {
      const session = await lifecycle.replace(() => create(token));
      if (token !== version) return;
      if (!session) { active = false; mark(false); return; }
      // Ownership transfer: the lifecycle published this session and
      // this transition is still current, so it may write progress.
      // A superseded candidate was disposed unpublished, never activated.
      session.activate?.();
    } catch (error) {
      if (token === version) {
        active = false; mark(false);
        options.title(failure(error));
      }
    }
  }
  async function city() {
    await transition(async token => {
      const { openCityEditor } = await import('./city-editor.ts');
      const editor = openCityEditor(options.host, { assets: options.assets(), forceWebGL: options.forceWebGL, quality: options.quality(),
        inspect: options.inspect, touch: options.touch, legacyDraft: () => loadIsland(options.storage()),
        exit() { if (token === version) void goTitle(); } });
      return { dispose: () => editor.dispose() };
    }, error => String(error));
  }
  /** F147: play a saved map from the main menu, progress persisted. */
  async function play(doc: CityDocument, progressStore: CityProgressStore | null, settings: CityPlaySettings) {
    await transition(async token => {
      const { playCity } = await import('./city-play.ts');
      const session = await playCity({
        host: options.host, assets: options.assets(), doc,
        forceWebGL: options.forceWebGL, inspect: options.inspect,
        touch: options.touch, quality: options.quality(),
        mode: 'menu', progressStore, settings, exitLabel: 'Exit to title',
        exit() { if (token === version) void goTitle(); },
        onError(error) {
          // Context loss / late render error: only the current
          // session may tear the mode down.
          if (token === version)
            void close().finally(() => options.title(String(error)));
        },
      });
      return { dispose: () => session.dispose(),
        activate: () => session.activate() };
    }, error => 'This map could not be played: ' + String(error));
  }
  return { city, play, active: () => active, close };
}
