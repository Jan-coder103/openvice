import type { InputSnapshot } from './index.ts';

export type Axes = Readonly<{ horizontal: number; forward: number }>;
export type Movement = Omit<InputSnapshot, 'sprint'> & { readonly sprint?: boolean; readonly axes?: Axes };
export const NEUTRAL_AXES: Axes = Object.freeze({ horizontal: 0, forward: 0 });

export function movementAxes(input: Movement): Axes {
  return input.axes ?? {
    horizontal: Number(input.moveRight) - Number(input.moveLeft),
    forward: Number(input.moveUp) - Number(input.moveDown),
  };
}

/** Radial dead zone and rescaled 0..1 throw. Screen-up means forward. */
export function stickAxes(dx: number, dy: number, radius: number): Axes {
  if (![dx,dy,radius].every(Number.isFinite) || radius <= 0) return NEUTRAL_AXES;
  const length = Math.hypot(dx,dy);
  const fraction = Math.min(1,length/radius);
  const deadZone = .16;
  if (fraction <= deadZone) return NEUTRAL_AXES;
  const strength = (fraction - deadZone) / (1 - deadZone);
  return { horizontal: dx / length * strength, forward: -dy / length * strength };
}
