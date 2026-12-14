import { createNoiseBuffer } from './engine-voice.ts';
import type { EngineAudioContext, EngineAudioNode, NoiseBufferHolder } from './engine-voice.ts';

/** Use the existing noise buffer and mixer for one quiet, rolling thunder voice. */
export function createThunderVoice(
  context: EngineAudioContext, destination: EngineAudioNode, strength: number, cache: NoiseBufferHolder, onEnd: () => void,
): { stop(): void } | null {
  if (!Number.isFinite(strength) || strength <= 0) return null;
  const gain = context.createGain();
  const noise = context.createBufferSource();
  const rumble = context.createBiquadFilter();
  const level = Math.min(1, strength) * .74;
  const now = context.currentTime;
  const length = 2.45;
  cache.buffer ??= createNoiseBuffer(context);
  noise.buffer = cache.buffer;
  noise.loop = true;
  rumble.type = 'lowpass';
  rumble.frequency.setValueAtTime(460, now);
  rumble.frequency.linearRampToValueAtTime(115, now + 1.65);
  rumble.Q.value = .55;
  gain.gain.setValueAtTime(0, now);
  for (const [seconds, multiplier] of [[.11, 1], [.43, .33], [.68, .68], [1.32, .25], [1.56, .34], [length, 0]] as const)
    gain.gain.linearRampToValueAtTime(level * multiplier, now + seconds);
  noise.connect(rumble);
  rumble.connect(gain);
  gain.connect(destination);
  let live = true;
  const release = () => {
    if (!live) return;
    live = false;
    noise.onended = null;
    noise.disconnect();
    rumble.disconnect();
    gain.disconnect();
    onEnd();
  };
  noise.onended = release;
  noise.start(now);
  noise.stop(now + length + .04);
  return { stop() { if (live) { noise.stop(); release(); } } };
}
