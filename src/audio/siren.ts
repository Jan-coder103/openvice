/**
 * Police siren with owner-requested distance falloff.
 *
 * The old sample loop played at a fixed gain island-wide. A procedural wail
 * lets the session apply the same distance gain and stereo pan pattern as
 * traffic engines and horns, with a complete cutoff at about 30 metres.
 */
import type {
  EngineAudioContext, EngineAudioNode, EngineGain, EngineOscillator, EnginePanner,
} from './engine-voice.ts';

export const SIREN_RANGE_METRES = 30;
export const SIREN_NEAR_GAIN = .42;

const clamp = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

/** Gain before the session master volume; exactly zero at and beyond range. */
export function sirenGain(distance: number): number {
  if (!Number.isFinite(distance) || distance >= SIREN_RANGE_METRES) return 0;
  const remaining = clamp(1 - Math.max(0, distance) / SIREN_RANGE_METRES, 0, 1);
  return SIREN_NEAR_GAIN * Math.pow(remaining, 1.35);
}

export function sirenPan(pan: number): number {
  return clamp(pan, -1, 1);
}

export interface SirenVoice {
  update(distance: number, pan: number): void;
  stop(): void;
}

export function createSirenVoice(
  context: EngineAudioContext,
  destination: EngineAudioNode,
): SirenVoice {
  const now = context.currentTime;
  const gain = context.createGain();
  gain.gain.value = 0;

  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 1900;
  dull.Q.value = .45;
  dull.connect(gain);

  let tail: EngineAudioNode = gain;
  const panner: EnginePanner | undefined = context.createStereoPanner?.();
  if (panner) {
    panner.pan.value = 0;
    gain.connect(panner);
    tail = panner;
  }
  tail.connect(destination);

  const carrier = context.createOscillator();
  carrier.type = 'triangle';
  carrier.frequency.value = 980;
  const carrierGain = context.createGain();
  carrierGain.gain.value = .82;
  carrier.connect(carrierGain);
  carrierGain.connect(dull);

  // A quiet octave partial gives the wail body without a harsh square edge.
  const partial = context.createOscillator();
  partial.type = 'sine';
  partial.frequency.value = 1960;
  const partialGain = context.createGain();
  partialGain.gain.value = .12;
  partial.connect(partialGain);
  partialGain.connect(dull);

  const wail = context.createOscillator();
  wail.type = 'sine';
  wail.frequency.value = .24;
  const wailDepth = context.createGain();
  wailDepth.gain.value = 270;
  wail.connect(wailDepth);
  wailDepth.connect(carrier.frequency);

  const partialWailDepth = context.createGain();
  partialWailDepth.gain.value = 540;
  wail.connect(partialWailDepth);
  partialWailDepth.connect(partial.frequency);

  const oscillators: EngineOscillator[] = [carrier, partial, wail];
  const gains: EngineGain[] = [gain, carrierGain, partialGain, wailDepth, partialWailDepth];
  for (const oscillator of oscillators) oscillator.start(now);

  let stopped = false;
  return {
    update(distance, pan) {
      if (stopped) return;
      const time = context.currentTime;
      gain.gain.setTargetAtTime(sirenGain(distance), time, .08);
      panner?.pan.setTargetAtTime(sirenPan(pan), time, .08);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const time = context.currentTime;
      gain.gain.cancelScheduledValues(time);
      gain.gain.setTargetAtTime(0, time, .04);
      const end = time + .18;
      let released = false;
      const release = (): void => {
        if (released) return;
        released = true;
        for (const oscillator of oscillators) oscillator.disconnect();
        for (const node of gains) node.disconnect();
        dull.disconnect();
        panner?.disconnect();
      };
      carrier.onended = release;
      for (const oscillator of oscillators) {
        if (oscillator !== carrier) oscillator.onended = () => oscillator.disconnect();
        try { oscillator.stop(end); } catch { release(); }
      }
    },
  };
}
