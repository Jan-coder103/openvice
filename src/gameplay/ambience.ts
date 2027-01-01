import type { LightPhase } from '../rendering/day-night.ts';

/**
 * F148 shared ambience levels. Place sources derive from semantic
 * data, never hard-coded original centres: town density (original
 * town band / city commercial-office-residential zone), coastal
 * surface sampling, industrial distance (original Portside/Coast
 * Guard sites / city industrial zone or marina placements) and
 * nature density (vegetation zone). Both runtimes feed the same
 * level calculation; site-specific original loops (wind farm,
 * quarry) stay with their authored sites.
 */
export type AmbienceInput = {
  readonly phase: LightPhase | undefined;
  /** 0 = no town, 1..3 = zone density. */
  readonly townDensity: number;
  readonly coastal: boolean;
  /** Metres to nearest industrial source, Infinity when none. */
  readonly industrialDistance: number;
  /** 0..3 vegetation/nature density around the player. */
  readonly natureDensity: number;
};
export type AmbienceLevels = {
  readonly traffic: number;
  readonly waves: number;
  readonly seagulls: number;
  readonly night: number;
  readonly industrialHum: number;
};

export function ambienceLevels(input: AmbienceInput): AmbienceLevels {
  const night = input.phase === 'night';
  return {
    traffic: input.townDensity > 0
      ? .12 * Math.min(1, .45 + input.townDensity * .28) : 0,
    waves: input.coastal ? .14 : 0,
    seagulls: input.coastal ? .1 : 0,
    night: night ? .11 * (1 + Math.min(3, input.natureDensity) * .25) : 0,
    industrialHum: Math.max(0, 1 - input.industrialDistance / 55)
      * (night ? .45 : 1),
  };
}
