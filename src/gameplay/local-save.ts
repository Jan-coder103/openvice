import { DEFAULT_CHANNEL_VOLUMES, readChannelVolumes } from '../audio/settings.ts';
import type { AudioSettings } from '../audio/settings.ts';
import { isCatchCount } from './fishing.ts';
import { isMarinaCharter, type MarinaCharter } from './marina-charter.ts';
import { isFuelFraction } from './fuel.ts';
import { isDealerSource } from './dealership.ts';
import { isPaint } from './workshop.ts';
import type { GarageCar } from './workshop.ts';
import { GOLDEN_PALMS, isGoldenPalmId } from './golden-palms.ts';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'openvice.progress';
export const AUDIO_SETTINGS_KEY = 'openvice.audio';
export type SavedPlace = Readonly<{ x: number; z: number; worldRevision: number }>;
export type SavedProgress = Readonly<{
  version: typeof SAVE_VERSION;
  place: SavedPlace | null;
  balance: number;
  completedDeliveries: readonly string[];
  vehicleDeliveries: number;
  garage: GarageCar | null;
  fishCaught?:number;
  marinaCharter?: MarinaCharter;
  jetSkiRented?: true;
  motelOwned?: true;
  emergencyCompleted?: number;
  emergencyBestChain?: number;
  goldenPalms?: readonly string[];
  worldDay?: number;
}>;
export type SavedAudio = AudioSettings;
export const DEFAULT_AUDIO: SavedAudio = Object.freeze({ volume: .65, muted: false, channels: DEFAULT_CHANNEL_VOLUMES });
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Availability = 'ready' | 'unavailable' | 'unreadable';
type RecordValue = Record<string, unknown>;
const isRecord = (value: unknown): value is RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const money = (value: unknown): value is number => finite(value) && Number.isSafeInteger(value) && value >= 0;

export function decodeProgress(raw: string): SavedProgress {
  if (raw.length > 12_000) throw Error('Oversized game save.');
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.version !== SAVE_VERSION || !money(value.balance) ||
    !money(value.vehicleDeliveries) || !Array.isArray(value.completedDeliveries) ||
    value.completedDeliveries.length > 64 ||
    !value.completedDeliveries.every((entry: unknown) => typeof entry === 'string' && /^[a-z0-9-]{1,60}$/.test(entry))) {
    throw Error('Unsupported or invalid game save.');
  }
  const position = value.place;
  const place = isRecord(position) && finite(position.x) && finite(position.z) && money(position.worldRevision)
    ? { x: position.x, z: position.z, worldRevision: position.worldRevision } : null;
  const record = value.garage;
  let garage: GarageCar | null = null;
  if (record !== null) {
    if (!isRecord(record) || typeof record.source !== 'string' ||
      (record.definition !== 'minivan' && record.definition !== 'pickup' && record.definition !== 'delivery-van') ||
      (!/^(?:parked|traffic):[a-z0-9:-]{1,80}$/.test(record.source) && !isDealerSource(record.source,record.definition)) ||
      !finite(record.scale) || record.scale <= 0 || record.scale > 2 ||
      !finite(record.integrity) || record.integrity < 0 || record.integrity > 1 ||
      (record.fuel !== undefined && !isFuelFraction(record.fuel)) ||
      !(record.paint === null || typeof record.paint === 'string' && isPaint(record.paint))) throw Error('Invalid stored car.');
    garage = {source:record.source, definition:record.definition, scale:record.scale, integrity:record.integrity, paint:record.paint,
      ...(isFuelFraction(record.fuel) ? {fuel:record.fuel} : {})};
  }
  const charter = value.marinaCharter;
  if (charter !== undefined && !isMarinaCharter(charter)) throw Error('Invalid marina charter.');
  if (value.jetSkiRented !== undefined && value.jetSkiRented !== true) throw Error('Invalid jet ski rental.');
  if (value.motelOwned !== undefined && value.motelOwned !== true) throw Error('Invalid motel ownership.');
  if (value.emergencyCompleted !== undefined && !money(value.emergencyCompleted)) throw Error('Invalid emergency count.');
  if (value.emergencyBestChain !== undefined && !money(value.emergencyBestChain)) throw Error('Invalid emergency chain.');
  if (value.goldenPalms !== undefined && (!Array.isArray(value.goldenPalms) ||
    value.goldenPalms.length > GOLDEN_PALMS.length ||
    !value.goldenPalms.every(isGoldenPalmId))) throw Error('Invalid golden palms.');
  if (value.worldDay !== undefined && !money(value.worldDay)) throw Error('Invalid world day.');
  const fishCaught=value.fishCaught;
  if(fishCaught!==undefined && !isCatchCount(fishCaught)) throw Error('Invalid catch count.');
  return {version:SAVE_VERSION, place, ...(fishCaught===undefined?{}:{fishCaught}), balance:value.balance, completedDeliveries:[...new Set<string>(value.completedDeliveries)],
    vehicleDeliveries:value.vehicleDeliveries, garage, ...(charter === undefined ? {} : { marinaCharter:charter }),
    ...(value.jetSkiRented === true ? { jetSkiRented:true as const } : {}),
    ...(value.motelOwned === true ? { motelOwned:true as const } : {}),
    ...(money(value.emergencyCompleted) && value.emergencyCompleted ? { emergencyCompleted:value.emergencyCompleted } : {}),
    ...(money(value.emergencyBestChain) && value.emergencyBestChain ? { emergencyBestChain:value.emergencyBestChain } : {}),
    ...(Array.isArray(value.goldenPalms) && value.goldenPalms.length
      ? { goldenPalms:[...new Set<string>(value.goldenPalms)] } : {}),
    ...(money(value.worldDay) && value.worldDay ? { worldDay:value.worldDay } : {})};
}

/** Unknown/corrupt formats are never replaced until the user explicitly resets. */
export function createLocalSave(storage: () => StoragePort, key = SAVE_KEY) {
  let availability: Availability = 'ready';
  let last: string | null = null;
  let loaded = false;
  return {
    load(): SavedProgress | null {
      try { last = storage().getItem(key); }
      catch { availability = 'unavailable'; return null; }
      loaded = true;
      if (last === null) return null;
      try { return decodeProgress(last); }
      catch { availability = 'unreadable'; return null; }
    },
    write(progress: SavedProgress): boolean {
      if (!loaded || availability === 'unreadable') return false;
      const next = JSON.stringify(progress);
      if (next === last && availability === 'ready') return true;
      try { storage().setItem(key, next); }
      catch { availability = 'unavailable'; return false; }
      availability = 'ready';
      last = next;
      return true;
    },
    reset(): boolean {
      try { storage().removeItem(key); }
      catch { if (availability !== 'unreadable') availability = 'unavailable'; return false; }
      availability = 'ready';
      last = null;
      loaded = true;
      return true;
    },
    status: () => availability,
  };
}

export function readAudioSettings(storage: () => StoragePort, key = AUDIO_SETTINGS_KEY): SavedAudio {
  try {
    const raw = storage().getItem(key);
    const value: unknown = raw !== null && raw.length < 512 ? JSON.parse(raw) : null;
    if (isRecord(value) && finite(value.volume) && value.volume >= 0 && value.volume <= 1 && typeof value.muted === 'boolean')
      return {volume:value.volume, muted:value.muted, channels:readChannelVolumes(value.channels)};
  } catch { /* Settings never prevent starting the game. */ }
  return DEFAULT_AUDIO;
}

export function writeAudioSettings(storage: () => StoragePort, settings: SavedAudio, key = AUDIO_SETTINGS_KEY): void {
  try { storage().setItem(key, JSON.stringify(settings)); }
  catch { /* The live controls still work without browser storage. */ }
}
