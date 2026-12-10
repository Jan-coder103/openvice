/** F048: normalized presentation only; seat ownership belongs to the game session. */
export interface ResidentTransferPose {
  readonly phase: 'enter' | 'exit';
  readonly progress: number;
}

const smooth = (from: number, to: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

/** Exit runs back through the same seat, duck, reach and stand key poses. */
export function getTransferArtPose(transfer: ResidentTransferPose) {
  const progress = Number.isFinite(transfer.progress) ? Math.max(0, Math.min(1, transfer.progress)) : 0;
  const t = transfer.phase === 'enter' ? progress : 1 - progress;
  const reach = smooth(.03, .34, t) * (1 - smooth(.48, .85, t));
  const duck = smooth(.16, .58, t) * (1 - smooth(.67, 1, t));
  const bend = smooth(.18, .86, t);
  return { reach, duck, bend, lean: .42 * duck + .1 * bend };
}
