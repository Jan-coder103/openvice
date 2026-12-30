import { createCloudTransition } from '../gameplay/teleport.ts';
import './cloud-transition.css';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** One bank of white SVG cloud puffs; mirrored for the right side. */
function cloudBank(side: 'left' | 'right'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 600 1000');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('cloud-transition__bank', `cloud-transition__bank--${side}`);
  // Back layer in a cooler white gives the bank depth at its edge.
  for (const [fill, inset] of [['#e8f1f4', 46], ['#ffffff', 0]] as const) {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('fill', fill);
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '0');
    rect.setAttribute('y', '-60');
    rect.setAttribute('width', String(430 - inset));
    rect.setAttribute('height', '1120');
    group.append(rect);
    const puffs: readonly (readonly [number, number, number])[] = [
      [430, -30, 150], [470, 120, 165], [425, 285, 140], [480, 435, 175],
      [430, 600, 145], [475, 750, 165], [425, 905, 140], [455, 1040, 155],
    ];
    for (const [cx, cy, r] of puffs) {
      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('cx', String(cx - inset));
      circle.setAttribute('cy', String(cy));
      circle.setAttribute('r', String(r));
      group.append(circle);
    }
    svg.append(group);
  }
  return svg;
}

/**
 * F146: white clouds slide in from both sides until the screen is
 * covered, the caller teleports while covered (held as long as tile
 * streaming needs), then the clouds retract. Input is swallowed for
 * the whole transition and a second run cannot start mid-flight.
 */
export function createCloudTransitionView(host: HTMLElement) {
  const overlay = document.createElement('div');
  overlay.className = 'cloud-transition';
  overlay.dataset.phase = 'idle';
  overlay.hidden = true;
  const left = cloudBank('left');
  const right = cloudBank('right');
  overlay.append(left, right);
  host.append(overlay);
  const transition = createCloudTransition();
  let frame = 0;
  let disposed = false;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (cover: number) => {
    // Ease the slide; at cover 1 both banks overlap past the centre,
    // so no seam of the world can show through.
    const eased = cover * cover * (3 - 2 * cover);
    left.style.transform = `translateX(${(-104 + eased * 96).toFixed(2)}%)`;
    right.style.transform = `translateX(${(104 - eased * 96).toFixed(2)}%) scaleX(-1)`;
  };
  const waitFor = (phase: 'covered' | 'idle') => new Promise<void>(resolve => {
    const step = (now: number) => {
      if (disposed) { resolve(); return; }
      const current = transition.tick(now);
      overlay.dataset.phase = current;
      draw(reducedMotion() ? (current === 'idle' ? 0 : 1) : transition.cover(now));
      if (current === phase) { resolve(); return; }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  });
  return {
    active: () => transition.active(),
    phase: () => transition.phase(),
    /** Runs cover -> midpoint (teleport) -> retract. False if busy. */
    async run(midpoint: () => Promise<void>): Promise<boolean> {
      if (disposed || !transition.begin(performance.now())) return false;
      overlay.hidden = false;
      overlay.dataset.phase = 'covering';
      draw(reducedMotion() ? 1 : 0);
      try {
        await waitFor('covered');
        if (disposed) return true;
        await midpoint();
        transition.release(performance.now());
        overlay.dataset.phase = 'retracting';
        await waitFor('idle');
      } finally {
        transition.reset();
        overlay.dataset.phase = 'idle';
        overlay.hidden = true;
      }
      return true;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      transition.reset();
      overlay.remove();
    },
  };
}
