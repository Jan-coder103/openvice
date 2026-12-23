/** Shared profiling helpers: scripted route movement and ms summaries. */
type Movement = Readonly<Record<'moveUp' | 'moveDown' | 'moveLeft' | 'moveRight', boolean>>;

const idle: Movement = Object.freeze({ moveUp: false, moveDown: false, moveLeft: false, moveRight: false });
const legs = ['moveRight', 'moveDown', 'moveLeft', 'moveUp'] as const;
const movements = legs.map(direction => Object.freeze({ ...idle, [direction]: true }));
const legSteps = 75;
/** One full four-leg walking square plus a neutral settle period. */
export const BENCHMARK_ROUTE_STEPS = legs.length * legSteps + 60;

export function routeMovement(step: number): Movement {
  return movements[Math.floor(step / legSteps)] ?? idle;
}

const round = (n: number): number => Math.round(n * 1000) / 1000;
export function summarizeMilliseconds(values: readonly number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((sum, dt) => sum + dt, 0) / values.length;
  const percentile = (q: number): number => sorted[Math.ceil(sorted.length * q) - 1] ?? 0;
  return { samples: values.length, mean: round(mean), median: round(percentile(0.5)),
    p95: round(percentile(0.95)), p99: round(percentile(0.99)), max: round(sorted.at(-1) ?? 0) };
}
