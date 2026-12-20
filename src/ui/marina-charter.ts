import { MARINA_PRICES } from '../gameplay/marina-charter.ts';
import type { MarinaAction, MarinaCharter } from '../gameplay/marina-charter.ts';
import './marina-charter.css';

export function createMarinaCharterView(
  host: HTMLElement,
  onAction: (action: MarinaAction) => void,
  reset: () => void,
) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K) => host.ownerDocument.createElement(tag);
  const panel = make('dialog'), title = make('h2'), header = make('header'), kicker = make('small');
  const status = make('p'), list = make('ul'), feedback = make('p'), close = make('button');
  panel.className = 'marina-charter';
  panel.setAttribute('aria-labelledby', 'marina-charter-title');
  panel.setAttribute('aria-describedby', 'marina-charter-status');
  title.id = 'marina-charter-title';
  title.textContent = 'Harbor Charters';
  kicker.textContent = 'PRIVATE BERTH';
  header.append(kicker, title);
  status.id = 'marina-charter-status';
  feedback.setAttribute('role', 'status');
  feedback.className = 'marina-charter__notice';
  feedback.hidden = true;
  close.type = 'button';
  close.textContent = 'Close';
  close.autofocus = true;
  close.addEventListener('click', () => panel.close());

  const row = (action: MarinaAction, name: string, detail: string, caption: string, accessibleName: string) => {
    const item = make('li'), text = make('div'), label = make('strong'), description = make('small');
    const button = make('button');
    label.textContent = name;
    description.textContent = detail;
    text.append(label, description);
    button.type = 'button';
    button.textContent = caption;
    button.setAttribute('aria-label', accessibleName);
    button.disabled = true;
    button.addEventListener('click', () => {
      if (panel.open && !button.disabled) onAction(action);
    });
    item.append(text, button);
    list.append(item);
    return { item, button };
  };
  const buy = row('buy', 'Buy a boat', 'Keep it at the private berth.',
    'Buy · $' + MARINA_PRICES.buy, 'Buy boat for $' + MARINA_PRICES.buy);
  const rent = row('rent', 'Rent a boat', 'One fee. Keep it until you return it.',
    'Rent · $' + MARINA_PRICES.rent, 'Rent boat for $' + MARINA_PRICES.rent);
  const release = row('return', 'End rental', 'Dock and disembark before returning. No refund.',
    'Return', 'Return rental');
  const jetSki = row('rent-jet-ski', 'Rent a jet ski', 'Fast and agile. South end of the private finger.',
    'Rent · $' + MARINA_PRICES.jetSkiRent, 'Rent jet ski for $' + MARINA_PRICES.jetSkiRent);
  const jetSkiRelease = row('return-jet-ski', 'End jet ski rental', 'Dock and disembark before returning. No refund.',
    'Return', 'Return jet ski rental');

  panel.addEventListener('close', reset);
  panel.append(header, status, list, feedback, close);
  host.append(panel);
  const notice = (message: string) => {
    feedback.textContent = message;
    feedback.hidden = !message;
  };

  return {
    isOpen: () => panel.open,
    update(cash: number, charter: MarinaCharter | null, canReturn: boolean,
      jetSkiRented = false, canReturnJetSki = false) {
      status.textContent = 'Cash $' + cash + ' · ' + (charter === 'owned'
        ? 'You own the boat at the private berth.'
        : charter === 'rented'
          ? canReturn ? 'Rental active. Ready to return.' : 'Rental active. Bring the boat back to the private berth to return it.'
          : 'Buy or rent one boat at the private berth. The public skiff is still free.');
      buy.item.hidden = rent.item.hidden = charter !== null;
      release.item.hidden = charter !== 'rented';
      buy.button.disabled = charter !== null || cash < MARINA_PRICES.buy;
      rent.button.disabled = charter !== null || cash < MARINA_PRICES.rent;
      release.button.disabled = charter !== 'rented' || !canReturn;
      jetSki.item.hidden = jetSkiRented;
      jetSkiRelease.item.hidden = !jetSkiRented;
      jetSki.button.disabled = jetSkiRented || cash < MARINA_PRICES.jetSkiRent;
      jetSkiRelease.button.disabled = !jetSkiRented || !canReturnJetSki;
      if (jetSkiRented) status.textContent += canReturnJetSki
        ? ' Jet ski rental active. Ready to return.'
        : ' Jet ski rental active. Bring it back to the finger to return it.';
    },
    open() { if (!panel.open) { notice(''); reset(); panel.showModal(); } },
    close() { if (panel.open) panel.close(); },
    notice,
    dispose() { if (panel.open) panel.close(); panel.remove(); },
  };
}
