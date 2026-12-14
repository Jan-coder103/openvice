import { EFFECTIVELY_FULL, fuelStatus } from '../gameplay/fuel.ts';
import type { FuelQuote } from '../gameplay/fuel.ts';
import './fuel.css';
import './workshop.css';

const shownPercent = (fraction: number) => fraction >= EFFECTIVELY_FULL ? 100 : Math.min(99, Math.ceil(fraction * 100));

export function createFuelView(host: HTMLElement, confirm: (quote: FuelQuote) => void, reset: () => void) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K) => host.ownerDocument.createElement(tag);
  const gauge = make('div');
  gauge.className = 'game-fuel';
  gauge.setAttribute('role','meter');
  gauge.setAttribute('aria-label','Fuel');
  gauge.setAttribute('aria-valuemin','0');
  gauge.setAttribute('aria-valuemax','100');
  gauge.hidden = true;
  const label = make('span'), track = make('span'), fill = make('i'), percent = make('span');
  label.textContent = 'Fuel';
  track.className = 'game-fuel__track';
  track.append(fill);
  gauge.append(label,track,percent);
  (host.querySelector('.game-minimap-shell') ?? host).append(gauge);

  const dialog = make('dialog'), title = make('h2'), balance = make('p'), message = make('p');
  const buy = make('button'), close = make('button');
  dialog.className = 'workshop-panel fuel-panel';
  dialog.setAttribute('aria-labelledby','fuel-station-title');
  title.id = 'fuel-station-title';
  title.textContent = 'Island Fuel';
  close.type = buy.type = 'button';
  close.textContent = 'Close (Esc)';
  close.autofocus = true;
  message.setAttribute('role','status');
  let quoted: FuelQuote | null = null;
  buy.addEventListener('click', () => { if (quoted) { const choice = quoted; quoted = null; buy.disabled = true; confirm(choice); } });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', reset);
  dialog.append(title,balance,message,buy,close);
  host.append(dialog);
  let previous: string | undefined;
  return {
    isOpen: () => dialog.open,
    update(fraction?: number) {
      gauge.hidden = fraction === undefined;
      if (fraction === undefined) return;
      const number = shownPercent(fraction), status = fuelStatus(fraction), key = number + ':' + status;
      if (key === previous) return;
      previous = key;
      gauge.dataset.status = status;
      label.textContent = status === 'reserve' ? 'Reserve' : 'Fuel';
      percent.textContent = number + '%';
      gauge.setAttribute('aria-valuenow',String(number));
      gauge.setAttribute('aria-valuetext',status === 'reserve' ? 'Empty; low-speed reserve' : number + '%');
      gauge.style.setProperty('--fuel-ratio', String(number / 100));
    },
    open(fraction: number, cash: number, quote: FuelQuote | null) {
      reset();
      if (!dialog.open) dialog.showModal();
      this.offer(fraction,cash,quote);
    },
    offer(fraction: number, cash: number, quote: FuelQuote | null, feedback = '') {
      quoted = quote;
      balance.textContent = 'Tank ' + shownPercent(fraction) + '% · Cash $' + cash;
      message.textContent = feedback || (quote?.kind === 'emergency'
        ? 'Not enough cash? Take a small emergency top-up.'
        : quote ? 'Confirm your purchase before cash is deducted.'
        : fraction >= EFFECTIVELY_FULL ? 'The tank is full.' : 'Not enough cash to refuel.');
      buy.hidden = !quote;
      buy.disabled = !quote;
      buy.textContent = quote?.kind === 'emergency' ? 'Emergency top-up · Free'
        : 'Refuel to ' + shownPercent(quote?.filledTo ?? fraction) + '% · $' + (quote?.price ?? 0);
    },
    close() { if (dialog.open) dialog.close(); },
    dispose() { if (dialog.open) dialog.close(); dialog.remove(); gauge.remove(); },
  };
}
