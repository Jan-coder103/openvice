import type { createDeliveries } from '../gameplay/deliveries.ts';
import './delivery.css';
type Parcel = NonNullable<ReturnType<ReturnType<typeof createDeliveries>['objective']>>;
type Vehicle = Readonly<{ kind:'vehicle-offer'|'vehicle-pickup'|'vehicle-dropoff'; title:string; message:string }>;
type Objective = Parcel | Vehicle | null;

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
  let previous = '';
  return {
    update(objective: Objective) {
      const parcel=objective && 'delivery' in objective ? objective : null;
      const title=objective ? 'title' in objective ? objective.title : objective.delivery.title : '';
      const message=parcel ? parcel.kind === 'pickup' ? `Pick up: ${parcel.stop.name} · $${parcel.delivery.reward}`
        : `Deliver the parcel to the ${parcel.stop.name.toLowerCase()}`
        : objective && 'message' in objective ? objective.message : '';
      const key=[objective?.kind,title,message].join('|');
      if(key===previous)return;
      previous=key;
      panel.hidden = !objective;
      if (!objective) return;
      panel.dataset.stage=objective.kind;
      heading.textContent=title;
      goal.textContent=message;
      cancel.hidden=!['dropoff','vehicle-pickup','vehicle-dropoff'].includes(objective.kind);
    },
    dispose() { cancel.removeEventListener('click',requestCancel); panel.remove(); },
  };
}
