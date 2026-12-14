import { DEALER_OFFERS } from '../gameplay/dealership.ts';
import type { DealerModel } from '../gameplay/dealership.ts';
import { DEALERSHIP_NAME } from '../world/dealership.ts';
import './dealership.css';

export function createDealerView(host: HTMLElement, buy: (model: DealerModel) => void, reset: () => void) {
  const panel = document.createElement('dialog');
  panel.className = 'dealer-panel';
  panel.setAttribute('aria-labelledby', 'dealer-title');
  const title = document.createElement('h2');
  title.id = 'dealer-title';
  title.textContent = DEALERSHIP_NAME;
  const kicker = document.createElement('small');
  kicker.textContent = 'ISLAND AUTO LOT';
  const heading = document.createElement('header');
  heading.append(kicker,title);
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.autofocus = true;
  close.addEventListener('click', () => panel.close());
  const status = document.createElement('p');
  status.className = 'dealer-status';
  const notice = document.createElement('p');
  notice.className = 'dealer-notice';
  notice.setAttribute('role','status');
  notice.hidden = true;
  const list = document.createElement('ul');
  const buttons = new Map<DealerModel, HTMLButtonElement>();
  for (const offer of DEALER_OFFERS) {
    const item = document.createElement('li');
    const text = document.createElement('div');
    const label = document.createElement('strong');
    label.textContent = offer.name;
    const desc = document.createElement('small');
    desc.textContent = offer.description;
    text.append(label,desc);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Buy · $' + offer.price;
    button.setAttribute('aria-label', 'Buy ' + offer.name + ' for $' + offer.price);
    button.addEventListener('click', () => buy(offer.id));
    buttons.set(offer.id,button);
    item.append(text,button);
    list.append(item);
  }
  panel.addEventListener('close',reset);
  panel.append(heading,status,list,notice,close);
  host.append(panel);
  const say = (message: string) => {
    notice.textContent = message;
    notice.hidden = !message;
  };
  return {
    isOpen: () => panel.open,
    update(balance: number, occupied: boolean) {
      status.textContent = 'Cash $' + balance + ' · ' + (occupied
        ? 'Garage slot occupied. Keep your current car or return later.'
        : 'Purchase goes to your garage. Collect it at Beachside Workshop.');
      for (const { id, price } of DEALER_OFFERS) buttons.get(id)!.disabled = occupied || balance < price;
    },
    open() { if (!panel.open) { say(''); reset(); panel.showModal(); } },
    notice: say,
    dispose() { if (panel.open) panel.close(); panel.remove(); },
  };
}
