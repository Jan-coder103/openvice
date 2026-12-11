import type { AudioSession } from '../audio/index.ts';
import './audio.css';

/** Accessible player control for the scene-owned master audio settings. */
export function createAudioControls(host: HTMLElement, audio: AudioSession, changed = () => {}) {
  const panel = document.createElement('section');
  panel.id = 'audio-controls';
  panel.className = 'game-audio-controls';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Audio controls');

  const mute = document.createElement('button');
  mute.type = 'button';
  mute.className = 'game-audio-controls__mute';
  const label = document.createElement('label');
  label.htmlFor = 'audio-volume';
  label.textContent = 'Volume';
  const volume = document.createElement('input');
  volume.id = 'audio-volume';
  volume.type = 'range';
  volume.min = '0';
  volume.max = '1';
  volume.step = '0.05';
  volume.value = String(audio.getVolume());
  volume.setAttribute('aria-label', 'Game sound volume');
  panel.append(mute, label, volume);
  host.append(panel);

  const updateMute = () => {
    const isMuted = audio.isMuted();
    mute.textContent = isMuted ? 'Unmute' : 'Mute';
    mute.setAttribute('aria-label', isMuted ? 'Unmute game sounds' : 'Mute game sounds');
    mute.setAttribute('aria-pressed', String(isMuted));
  };
  const onMute = () => { audio.setMuted(!audio.isMuted()); updateMute(); changed(); };
  const onVolume = () => { audio.setVolume(Number(volume.value)); changed(); };
  mute.addEventListener('click', onMute);
  volume.addEventListener('input', onVolume);
  updateMute();

  return {
    sync() { volume.value = String(audio.getVolume()); updateMute(); },
    dispose() {
      mute.removeEventListener('click', onMute);
      volume.removeEventListener('input', onVolume);
      panel.remove();
    },
  };
}
