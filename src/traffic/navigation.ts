import { GATE_REQUEST_DISTANCE } from './junctions.ts';
import type { TrafficPlan } from './junctions.ts';

import { chooseConnection, indexOutgoing } from './connections.ts';

/** Progress remains in the connection's coordinate system until all
 * intersecting reservations have cleared the joining curve. */
export function connectionReleaseAt(plan: TrafficPlan) {
  const end = plan.turn!.end;
  return Math.max(end+4,...plan.gates.filter(g=>g.enter<=end+3&&g.exit>=end-3).map(g=>g.exit+3.1));
}

export type RouteDecision = Readonly<{
  id: string; at: number; deadline: number; straight: boolean;
  links: readonly TrafficPlan[];
}>;

/** Directed decisions on the original lane geometry. Turns use a shared
 * prefix and destination suffix; no new collision or geometry is created
 * in the frame loop. Closely spaced conflicting gates retain their
 * existing shared reservation ID. */
export function createNavigationGraph(plans: ReadonlyMap<string, TrafficPlan>) {
  const grouped = indexOutgoing([...plans.values()].filter(plan=>plan.turn && plan.continuation),plan=>plan.turn!.approach);
  const byLane = new Map<string, RouteDecision[]>();
  for(const [lane, alternatives] of grouped){
    const byGate=new Map<string,TrafficPlan[]>();
    for (const plan of alternatives) {
      if (!plan.turn || !plan.continuation ||
        !plans.has(plan.continuation.lane) || !plans.has(plan.turn.approach)) continue;
      const turn = plan.turn;
      const gate = plan.gates.find(g => g.enter <= turn.start && g.exit >= turn.start);
      if (!gate && plan.continuation.direction !== 'around') continue;
      const id = gate?.id ?? 'end:' + turn.approach;
      const list = byGate.get(id) ?? [];
      if (!list.some(p => p.continuation!.lane === plan.continuation!.lane)) list.push(plan);
      byGate.set(id, list);
    }
    const decisions = [...byGate].map(([id, links]) => {
      const start = Math.min(...links.map(p => p.turn!.start + (p.sourceAt ?? 0)));
      const entry = Math.min(...links.map(p => (p.gates.find(g => g.id === id && g.enter <= p.turn!.start && g.exit >= p.turn!.start)?.enter ?? p.turn!.start) + (p.sourceAt ?? 0)));
      const at = Math.max(0, Math.min(entry - GATE_REQUEST_DISTANCE - 4, start - 20));
      return { id, at,
        deadline: id.startsWith('end:') ? start-3 : Math.min(entry - 4, start - 6), straight: !id.startsWith('end:'),
        links: links.filter(link => (link.sourceAt ?? 0) <= at + 1e-6) };
    }).sort((a,b) => a.at - b.at);
    byLane.set(lane, decisions);
  }
  // Connector endpoints are not through roads. Only enter one when it
  // has an onward exit beyond the joining curve, not a dead stub.
  for (const [lane, decisions] of byLane) {
    const filtered = decisions.map(d => ({...d, links: d.links.filter(link => {
      const exit = link.continuation!;
      if (plans.get(exit.lane)?.lane.kind !== 'connector') return true;
      const joined=exit.at+connectionReleaseAt(link)-link.turn!.end;
      return (byLane.get(exit.lane) ?? []).some(next => next.deadline > joined+5 && next.links.length > 0);
    })})).filter(d => d.links.length > 0 && d.deadline >= 0);
    if (plans.get(lane)?.lane.kind === 'connector' && filtered.length) {
      const last = filtered[filtered.length-1]!;
      filtered[filtered.length-1] = {...last, straight:false};
    }
    byLane.set(lane, filtered);
  }
  return {
    decisions: (lane: string): readonly RouteDecision[] => byLane.get(lane) ?? [],
    // Straight is an explicit choice, except for an authored turnaround
    // or the last viable connector exit.
    choose: (decision: RouteDecision, actor: number, index: number) =>
      chooseConnection<TrafficPlan | null>(decision.straight ? [null,...decision.links] : decision.links, actor,index) ?? null,
  };
}
