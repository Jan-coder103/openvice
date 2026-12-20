import { DEATH_FEE, treatmentPrice } from '../gameplay/hospital.ts';
import './hospital.css';

export function createHospitalView(
  host: HTMLElement,
  onTreat: () => void,
  reset: () => void,
) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K) => host.ownerDocument.createElement(tag);
  const panel = make('dialog'), title = make('h2'), header = make('header'), kicker = make('small');
  const status = make('p'), list = make('ul'), feedback = make('p'), close = make('button');
  panel.className = 'hospital-panel';
  panel.setAttribute('aria-labelledby', 'hospital-title');
  panel.setAttribute('aria-describedby', 'hospital-status');
  title.id = 'hospital-title';
  title.textContent = 'Town Hospital';
  kicker.textContent = 'EMERGENCY · OPEN AROUND THE CLOCK';
  header.append(kicker, title);
  status.id = 'hospital-status';
  feedback.setAttribute('role', 'status');
  feedback.className = 'hospital-panel__notice';
  feedback.hidden = true;
  close.type = 'button';
  close.textContent = 'Close';
  close.autofocus = true;
  close.addEventListener('click', () => panel.close());

  const item = make('li'), text = make('div'), label = make('strong'), description = make('small');
  const treat = make('button');
  label.textContent = 'Get treated';
  description.textContent = 'Full health, priced by how much you are missing. '
    + 'If the worst happens out there, you wake up here and the bill is $'
    + DEATH_FEE + ' or whatever cash you carry.';
  text.append(label, description);
  treat.type = 'button';
  treat.addEventListener('click', () => { if (panel.open && !treat.disabled) onTreat(); });
  item.append(text, treat);
  list.append(item);

  panel.addEventListener('close', reset);
  panel.append(header, status, list, feedback, close);
  host.append(panel);
  const notice = (message: string) => {
    feedback.textContent = message;
    feedback.hidden = !message;
  };

  return {
    isOpen: () => panel.open,
    update(cash: number, current: number, max: number) {
      const price = treatmentPrice(current, max);
      status.textContent = 'Cash $' + cash + ' · Health ' + Math.round(current) + '/' + max
        + (price > 0 ? '. The paramedic can patch you up right away.'
          : '. You are in perfect health.');
      treat.textContent = price > 0 ? 'Treat · $' + price : 'Treat';
      treat.setAttribute('aria-label', price > 0
        ? 'Get treated for $' + price : 'Get treated');
      treat.disabled = price <= 0 || cash < price;
    },
    open() { if (!panel.open) { notice(''); reset(); panel.showModal(); } },
    close() { if (panel.open) panel.close(); },
    notice,
    dispose() { if (panel.open) panel.close(); panel.remove(); },
  };
}
