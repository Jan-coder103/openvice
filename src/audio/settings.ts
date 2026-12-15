/** F096 shared settings contract; category levels multiply the master volume. */
export const AUDIO_CHANNELS = ['footsteps', 'engines', 'siren', 'shots'] as const;
export type AudioChannel = typeof AUDIO_CHANNELS[number];
export type AudioChannelVolumes = Readonly<Record<AudioChannel, number>>;
export type AudioSettings = Readonly<{ volume: number; muted: boolean; channels: AudioChannelVolumes }>;
export const DEFAULT_CHANNEL_VOLUMES: AudioChannelVolumes = Object.freeze({
  footsteps: 1, engines: 1, siren: 1, shots: 1,
});

/** Old preferences and individually corrupt channel fields keep the original mix. */
export function readChannelVolumes(value: unknown): AudioChannelVolumes {
  const record = value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const result = { ...DEFAULT_CHANNEL_VOLUMES };
  for (const channel of AUDIO_CHANNELS) {
    const level = record[channel];
    if (typeof level === 'number' && Number.isFinite(level) && level >= 0 && level <= 1) result[channel] = level;
  }
  return result;
}
