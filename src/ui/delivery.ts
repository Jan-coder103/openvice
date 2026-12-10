import type { createDeliveries } from '../gameplay/deliveries.ts';
import './delivery.css';
type Objective = ReturnType<ReturnType<typeof createDeliveries>['objective']>;

export function createDeliveryView(host: HTMLElement, requestCancel: () => void) {
  const panel = document.createElement('aside');
  panel.className = 'game-delivery';
  const heading = document.createElement('strong');
  const goal = document.createElement('span');
  const summary = document.createElement('div');
  summary.setAttribute('role','status');
  summary.append(heading, goal);
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel delivery';
  cancel.addEventListener('click',requestCancel);
  panel.append(summary,cancel);
  host.append(panel);
  let previous: Objective | undefined;
  return {
    update(objective: Objective) {
      if (objective === previous) return;
      previous = objective;
      panel.hidden = !objective;
      if (!objective) return;
      panel.dataset.stage = objective.kind;
      heading.textContent = objective.delivery.title;
      goal.textContent = objective.kind === 'pickup' ? `Pick up: ${objective.stop.name} · $${objective.delivery.reward}`
        : `Deliver the parcel to the ${objective.stop.name.toLowerCase()}`;
      cancel.hidden = objective.kind !== 'dropoff';
    },
    dispose() { cancel.removeEventListener('click',requestCancel); panel.remove(); },
  };
}
