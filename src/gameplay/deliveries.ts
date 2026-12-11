import type { Reward } from './wallet.ts';

type Point = Readonly<{ x: number; z: number }>;
export type DeliveryStop = Point & Readonly<{ name: string }>;
export type Delivery = Readonly<{ id: string; title: string; reward: number; pickup: DeliveryStop; dropoff: DeliveryStop }>;
export const DELIVERY_RANGE = 2.45;
type Objective = Readonly<{ kind: 'pickup' | 'dropoff'; delivery: Delivery; stop: DeliveryStop }>;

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
  let active: Delivery | null = null;
  let objective: Objective | null = null;
  function refresh() {
    const offer = offers.find(d => !completed.has(d.id));
    objective = active ? { kind:'dropoff', delivery:active, stop:active.dropoff }
      : offer ? { kind:'pickup', delivery:offer, stop:offer.pickup } : null;
  }
  refresh();
  function nearby(point: Point) {
    return objective && Math.hypot(point.x - objective.stop.x, point.z - objective.stop.z) <= DELIVERY_RANGE
      ? objective : null;
  }
  return {
    objective: () => objective,
    nearby,
    interact(point: Point) {
      const current = nearby(point);
      if (!current) return false;
      const { delivery } = current;
      if (current.kind === 'pickup') active = delivery;
      else {
        const paid = credit({ id: 'delivery:' + delivery.id, amount: delivery.reward, label: 'Delivery complete' });
        if (!paid) return true;
        completed.add(delivery.id);
        active = null;
      }
      refresh();
      return true;
    },
    cancel() {
      if (!active) return false;
      active = null;
      refresh();
      return true;
    },
    snapshot: () => ({ active: active?.id ?? null, completed: [...completed], objective }),
  };
}
