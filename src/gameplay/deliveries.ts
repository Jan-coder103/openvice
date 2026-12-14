import type { Reward } from './wallet.ts';

type Point = Readonly<{ x: number; z: number }>;
export type DeliveryStop = Point & Readonly<{ name: string }>;
export type Delivery = Readonly<{ id: string; title: string; reward: number; pickup: DeliveryStop; dropoff: DeliveryStop }>;
export const DELIVERY_RANGE = 2.45;

/** Seconds allowed for the speed bonus: a brisk drive plus handover slack. */
export function deliveryParSeconds(delivery: Delivery) {
  const metres = Math.hypot(delivery.dropoff.x - delivery.pickup.x, delivery.dropoff.z - delivery.pickup.z);
  return Math.ceil(metres / 7 + 25);
}
/** Extra cash for beating the par time, rounded to whole five-dollar steps. */
export function deliveryBonus(delivery: Delivery) {
  return Math.round(delivery.reward / 10) * 5;
}

type Objective = Readonly<{
  kind: 'pickup' | 'dropoff'; delivery: Delivery; stop: DeliveryStop;
  /** Base pay for this job; the bonus is added on a fast handover. */
  reward: number; bonus: number; parSeconds: number;
  /** Seconds since pickup (0 while the job is only an offer). */
  elapsed: number; bonusLeft: number;
}>;

/**
 * Repeatable supermarket delivery jobs (F087, building on the F058 parcel).
 * One offer at a time, always collected at the pickup stop; completing a job
 * rotates to the next route, so jobs never run out. Cancelling hands the
 * parcel back and re-offers the same job at the supermarket. The par timer only gates the
 * speed bonus — a slow delivery still pays the base reward, so there is no
 * failure state or softlock. Any transport works; pickup and handover happen
 * on foot (enforced by the composition root). The active job is session-only:
 * a reload discards it, while the balance and the set of routes completed at
 * least once persist through the existing save fields.
 */
export function createDeliveries(definitions: readonly Delivery[], credit: (reward: Reward) => boolean, restored: readonly string[] = []) {
  const completed = new Set<string>();
  const ids = new Set<string>();
  const offers = definitions.map(delivery => {
    if (!delivery.id.trim() || ids.has(delivery.id) || !delivery.title.trim() ||
        !Number.isSafeInteger(delivery.reward) || delivery.reward <= 0 ||
        ![delivery.pickup, delivery.dropoff].every(p => p.name.trim() && Number.isFinite(p.x) && Number.isFinite(p.z))) {
      throw new Error('Invalid delivery definition.');
    }
    ids.add(delivery.id);
    return { ...delivery, pickup: { ...delivery.pickup }, dropoff: { ...delivery.dropoff } };
  });
  for (const id of restored) if (ids.has(id)) completed.add(id);
  // Resume the rotation after the routes already completed in earlier saves.
  let index = offers.length ? completed.size % offers.length : 0;
  let active: Delivery | null = null;
  let elapsed = 0;
  let serial = 0;
  let jobsDone = 0;
  let objective: Objective | null = null;
  function refresh() {
    const delivery = active ?? offers[index];
    if (!delivery) { objective = null; return; }
    const parSeconds = deliveryParSeconds(delivery);
    objective = {
      kind: active ? 'dropoff' : 'pickup', delivery,
      stop: active ? delivery.dropoff : delivery.pickup,
      reward: delivery.reward, bonus: deliveryBonus(delivery), parSeconds,
      elapsed: active ? elapsed : 0,
      bonusLeft: active ? Math.max(0, parSeconds - elapsed) : parSeconds,
    };
  }
  refresh();
  function nearby(point: Point) {
    return objective && Math.hypot(point.x - objective.stop.x, point.z - objective.stop.z) <= DELIVERY_RANGE
      ? objective : null;
  }
  function rotate() {
    if (offers.length) index = (index + 1) % offers.length;
    active = null;
    elapsed = 0;
    refresh();
  }
  return {
    objective: () => objective,
    nearby,
    step(seconds: number) {
      if (!active || !Number.isFinite(seconds) || seconds <= 0) return;
      elapsed += seconds;
      refresh();
    },
    interact(point: Point) {
      const current = nearby(point);
      if (!current) return false;
      const { delivery } = current;
      if (current.kind === 'pickup') {
        active = delivery;
        elapsed = 0;
        refresh();
      } else {
        const fast = elapsed <= current.parSeconds;
        const amount = delivery.reward + (fast ? current.bonus : 0);
        const paid = credit({
          id: `delivery:${delivery.id}:${++serial}`, amount,
          label: fast ? 'Delivery complete · speed bonus' : 'Delivery complete',
        });
        if (!paid) return true;
        completed.add(delivery.id);
        jobsDone++;
        rotate();
      }
      return true;
    },
    cancel() {
      if (!active) return false;
      active = null;
      elapsed = 0;
      refresh();
      return true;
    },
    snapshot: () => ({ active: active?.id ?? null, completed: [...completed], jobsDone, objective }),
  };
}
