import type { AssetRegistry } from '../assets/index';

/** R049: authored gameplay collision, independent of decorative mesh bounds. */
export interface PropDefinition {
  readonly id: string;
  readonly model: string;
  readonly collider: {
    readonly shape: 'cuboid';
    readonly halfExtents: readonly [number, number, number];
    readonly center: readonly [number, number, number];
  };
  readonly massKg: number;
  readonly friction: number;
  readonly restitution: number;
  /** Minimum impact impulse in N s; provisional F033 tuning. */
  readonly activationImpulse: number;
  readonly interaction: 'knockdown' | 'push';
  readonly initialState: 'fixed';
  readonly reset: 'on-unload';
}

const prop = (id: string, model: string, size: readonly [number, number, number], massKg: number,
  activationImpulse: number, interaction: PropDefinition['interaction']): PropDefinition => ({
  id, model, collider: { shape: 'cuboid', halfExtents: size.map(n => n / 2) as [number, number, number],
    center: [0, size[1] / 2, 0] }, massKg, friction: .65, restitution: .05,
  activationImpulse, interaction, initialState: 'fixed', reset: 'on-unload',
});
const defaults = [
  prop('street-light', 'cobra-head-street-light-3e25b8', [.3, 6, .3], 90, 900, 'knockdown'),
  prop('traffic-light', 'traffic-light-5e5ae6', [.35, 5, .35], 110, 1100, 'knockdown'),
  prop('chain-fence', 'chain-link-fence-run-6c3d68', [4, 2, .15], 45, 450, 'knockdown'),
  prop('rail-fence', 'campground-rail-fence-run-524013', [4, 1.2, .2], 35, 350, 'knockdown'),
  prop('picking-bin', 'open-front-picking-bin-3d82ed', [1.2, 1.2, 1], 30, 120, 'push'),
  prop('wheelie-bin', 'roll-out-wheelie-bin-3b540e', [.6, 1.1, .7], 15, 60, 'push'),
  prop('waste-bin', 'wastepaper-bin-8f76b5', [.5, .8, .5], 10, 40, 'push'),
] as const;

/** No engine resources, placement, activation or reset execution in F032. */
export function createPropRegistry(assets: AssetRegistry, definitions: readonly PropDefinition[] = defaults) {
  const entries = new Map<string, PropDefinition>();
  for (const d of definitions) {
    const model = assets.getModel(d.model);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.id) || entries.has(d.id)
      || !['props/street', 'props/garden'].includes(model.category)
      || model.redistribution.status !== 'approved'
      || d.collider.shape !== 'cuboid' || d.collider.halfExtents.length !== 3 || d.collider.center.length !== 3
      || !d.collider.halfExtents.every(n => Number.isFinite(n) && n > 0)
      || !d.collider.center.every(Number.isFinite)
      || ![d.massKg, d.activationImpulse].every(n => Number.isFinite(n) && n > 0)
      || ![d.friction, d.restitution].every(n => Number.isFinite(n) && n >= 0 && n <= 1)
      || !['knockdown', 'push'].includes(d.interaction) || d.initialState !== 'fixed' || d.reset !== 'on-unload') {
      throw new Error('Invalid interactive prop definition.');
    }
    entries.set(d.id, Object.freeze({ ...d, collider: Object.freeze({ ...d.collider,
      halfExtents: Object.freeze([...d.collider.halfExtents]) as readonly [number, number, number],
      center: Object.freeze([...d.collider.center]) as readonly [number, number, number] }) }));
  }
  return Object.freeze({ definitions: Object.freeze([...entries.values()]),
    get(id: string): PropDefinition {
      const definition = entries.get(id);
      if (!definition) throw new Error(`Unknown interactive prop: ${id}`);
      return definition;
    },
  });
}
