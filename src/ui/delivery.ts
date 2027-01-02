import type { createDeliveries } from '../gameplay/deliveries.ts';
import './delivery.css';
type Parcel = NonNullable<ReturnType<ReturnType<typeof createDeliveries>['objective']>>;
type Vehicle = Readonly<{ kind:'vehicle-offer'|'vehicle-pickup'|'vehicle-dropoff'|'emergency-pickup'|'emergency-hospital'|'emergency-offer'; title:string; message:string; cancelLabel?:string }>;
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
      const clock=(seconds:number)=>{const total=Math.ceil(seconds);return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;};
      const message=parcel ? parcel.kind === 'pickup'
        ? `Pick up at ${parcel.stop.name} · to ${parcel.delivery.dropoff.name} · $${parcel.reward} + $${parcel.bonus} under ${clock(parcel.parSeconds)}`
        : parcel.bonusLeft>0
          ? `Deliver to ${parcel.stop.name} · $${parcel.reward} + $${parcel.bonus} bonus · ${clock(parcel.bonusLeft)} left`
          : `Deliver to ${parcel.stop.name} · $${parcel.reward} (bonus expired)`
        : objective && 'message' in objective ? objective.message : '';
      const key=[objective?.kind,title,message].join('|');
      if(key===previous)return;
      previous=key;
      panel.hidden = !objective;
      if (!objective) return;
      panel.dataset.stage=objective.kind;
      heading.textContent=title;
      goal.textContent=message;
      cancel.hidden=!['dropoff','vehicle-pickup','vehicle-dropoff','emergency-pickup','emergency-hospital'].includes(objective.kind);
      cancel.textContent=objective && 'cancelLabel' in objective && objective.cancelLabel ? objective.cancelLabel : 'Cancel delivery';
    },
    dispose() { cancel.removeEventListener('click',requestCancel); panel.remove(); },
  };
}
