export type QualityTier = 'high' | 'balanced' | 'low';

export const QUALITY_TIERS = ['high', 'balanced', 'low'] as const;
export const DEFAULT_QUALITY: QualityTier = 'high';
export const QUALITY_SETTINGS_KEY = 'openvice.graphics-quality';
export const QUALITY_SETTINGS = {
  high: { pixelScale: 1, optionalDetails: true, shadows: true },
  balanced: { pixelScale: 1, optionalDetails: false, shadows: false },
  low: { pixelScale: .75, optionalDetails: false, shadows: false },
} as const;

export const qualityLabel = (tier: QualityTier): string => tier[0]!.toUpperCase() + tier.slice(1);

export function parseQualityTier(value: string | null): QualityTier | undefined {
  return value === 'high' || value === 'balanced' || value === 'low' ? value : undefined;
}

export const PUDDLE_REFLECTIONS_KEY = 'openvice.puddle-reflections';

type QualityStorage = () => Pick<Storage, 'getItem' | 'setItem'>;

export function readGraphicsQuality(storage: QualityStorage, key = QUALITY_SETTINGS_KEY): QualityTier {
  try { return parseQualityTier(storage().getItem(key)) ?? DEFAULT_QUALITY; }
  catch { return DEFAULT_QUALITY; }
}

export function saveGraphicsQuality(storage: QualityStorage, tier: QualityTier, key = QUALITY_SETTINGS_KEY): void {
  try { storage().setItem(key, tier); }
  catch { /* The selection still applies for this page session. */ }
}

export function readPuddleReflections(storage: QualityStorage, key = PUDDLE_REFLECTIONS_KEY): boolean {
  try { return storage().getItem(key) !== 'off'; }
  catch { return true; }
}

export function savePuddleReflections(storage: QualityStorage, enabled: boolean, key = PUDDLE_REFLECTIONS_KEY): void {
  try { storage().setItem(key, enabled ? 'on' : 'off'); }
  catch { /* The selection still applies for this page session. */ }
}

export const WIREFRAME_VIEW_KEY = 'openvice.wireframe-view';

export function readWireframeView(storage: QualityStorage, key = WIREFRAME_VIEW_KEY): boolean {
  try { return storage().getItem(key) === 'on'; }
  catch { return false; }
}

export function saveWireframeView(storage: QualityStorage, enabled: boolean, key = WIREFRAME_VIEW_KEY): void {
  try { storage().setItem(key, enabled ? 'on' : 'off'); }
  catch { /* The selection still applies for this page session. */ }
}
