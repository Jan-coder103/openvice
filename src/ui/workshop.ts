import { PAINTS, SERVICE_PRICES } from '../gameplay/workshop.ts';
import type { Paint } from '../gameplay/workshop.ts';
import './workshop.css';

export type WorkshopAction = 'repair' | 'store' | 'retrieve' | Paint;
type Actions = Readonly<Partial<Record<WorkshopAction, boolean>>>;

export function createWorkshopView(host: HTMLElement, act: (action: WorkshopAction) => void, reset: () => void) {
  const panel = document.createElement('dialog');
  panel.className = 'workshop-panel';
  panel.setAttribute('aria-labelledby', 'workshop-title');
  const title = document.createElement('h2');
  title.id = 'workshop-title';
  title.textContent = 'Beachside Workshop';
  const notice = document.createElement('p');
  notice.className = 'workshop-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  const buttons = new Map<WorkshopAction, HTMLButtonElement>();
  for (const [key, label] of [['repair', 'Repair · $' + SERVICE_PRICES.repair],
    ...PAINTS.map(p => [p.id, p.label + ' · $' + SERVICE_PRICES.paint] as const),
    ['store', 'Store car'], ['retrieve', 'Retrieve car']] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => act(key));
    buttons.set(key, button);
  }
  const status = document.createElement('p');
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close (Esc)';
  close.autofocus = true;
  close.addEventListener('click', () => panel.close());
  panel.addEventListener('close', reset);
  panel.append(title, status, ...buttons.values(), close);
  host.append(panel, notice);
  return {
    isOpen: () => panel.open,
    setTitle(text: string) { title.textContent = text; },
    update(actions: Actions, description: string) {
      status.textContent = description;
      for (const [key, button] of buttons) {
        button.hidden = !(key in actions);
        button.disabled = !actions[key];
      }
    },
    open() { if (!panel.open) { reset(); panel.showModal(); } },
    close() { if (panel.open) panel.close(); },
    notice(message: string) { notice.textContent = message; notice.hidden = !message; },
    dispose() { if (panel.open) panel.close(); panel.remove(); notice.remove(); },
  };
}
