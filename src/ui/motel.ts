import { MOTEL_PRICE } from '../gameplay/motel.ts';
import './motel.css';

export function createMotelView(
  host: HTMLElement,
  onBuy: () => void,
  reset: () => void,
) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K) => host.ownerDocument.createElement(tag);
  const panel = make('dialog'), title = make('h2'), header = make('header'), kicker = make('small');
  const status = make('p'), list = make('ul'), feedback = make('p'), close = make('button');
  panel.className = 'motel-panel';
  panel.setAttribute('aria-labelledby', 'motel-title');
  panel.setAttribute('aria-describedby', 'motel-status');
  title.id = 'motel-title';
  title.textContent = 'Palms Motel';
  kicker.textContent = 'SAFEHOUSE FOR SALE';
  header.append(kicker, title);
  status.id = 'motel-status';
  feedback.setAttribute('role', 'status');
  feedback.className = 'motel-panel__notice';
  feedback.hidden = true;
  close.type = 'button';
  close.textContent = 'Close';
  close.autofocus = true;
  close.addEventListener('click', () => panel.close());

  const item = make('li'), text = make('div'), label = make('strong'), description = make('small');
  const buy = make('button');
  label.textContent = 'Buy the Palms Motel';
  description.textContent = 'Your suite is the east ground-floor unit. '
    + 'The garage beside it stores your car, the bed skips the night, '
    + 'and you wake up here after a restart.';
  text.append(label, description);
  buy.type = 'button';
  buy.textContent = 'Buy · $' + MOTEL_PRICE;
  buy.setAttribute('aria-label', 'Buy the Palms Motel for $' + MOTEL_PRICE);
  buy.disabled = true;
  buy.addEventListener('click', () => { if (panel.open && !buy.disabled) onBuy(); });
  item.append(text, buy);
  list.append(item);

  const ownedNote = make('li'), ownedText = make('div'), ownedLabel = make('strong'),
    ownedDescription = make('small');
  ownedLabel.textContent = 'You own the Palms Motel';
  ownedDescription.textContent = 'Suite: east ground-floor unit. Garage: east bay. '
    + 'Pool, parking and the courtyard are yours.';
  ownedText.append(ownedLabel, ownedDescription);
  ownedNote.append(ownedText);
  list.append(ownedNote);

  panel.addEventListener('close', reset);
  panel.append(header, status, list, feedback, close);
  host.append(panel);
  const notice = (message: string) => {
    feedback.textContent = message;
    feedback.hidden = !message;
  };

  return {
    isOpen: () => panel.open,
    update(cash: number, owned: boolean) {
      status.textContent = 'Cash $' + cash + ' · ' + (owned
        ? 'Welcome home. The night clerk keeps the vacancy sign lit for guests.'
        : 'The whole motel, pool and garage included. One payment, yours for good.');
      item.hidden = owned;
      ownedNote.hidden = !owned;
      buy.disabled = owned || cash < MOTEL_PRICE;
    },
    open() { if (!panel.open) { notice(''); reset(); panel.showModal(); } },
    close() { if (panel.open) panel.close(); },
    notice,
    dispose() { if (panel.open) panel.close(); panel.remove(); },
  };
}
