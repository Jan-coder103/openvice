import { MARKET_VENDORS } from '../gameplay/market.ts';
import type { MarketSchedule } from '../gameplay/market.ts';
import './market.css';

/** F120: one dialog per vendor counter; the closed-day sign opens the
 * same panel with the schedule and no items. */
export function createMarketView(
  host: HTMLElement,
  onBuy: (itemId: string) => void,
  reset: () => void,
) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K) => host.ownerDocument.createElement(tag);
  const panel = make('dialog'), title = make('h2'), header = make('header'), kicker = make('small');
  const status = make('p'), list = make('ul'), feedback = make('p'), close = make('button');
  panel.className = 'market-panel';
  panel.setAttribute('aria-labelledby', 'market-title');
  panel.setAttribute('aria-describedby', 'market-status');
  title.id = 'market-title';
  kicker.textContent = 'WEEKLY MARKET · CIVIC SQUARE';
  header.append(kicker, title);
  status.id = 'market-status';
  feedback.setAttribute('role', 'status');
  feedback.className = 'market-panel__notice';
  feedback.hidden = true;
  close.type = 'button';
  close.textContent = 'Close';
  close.autofocus = true;
  close.addEventListener('click', () => panel.close());
  panel.addEventListener('close', reset);
  panel.append(header, status, list, feedback, close);
  host.append(panel);

  let vendorId: string | null = null;
  const notice = (message: string) => {
    feedback.textContent = message;
    feedback.hidden = !message;
  };

  return {
    isOpen: () => panel.open,
    vendor: () => vendorId,
    update(cash: number, current: number, max: number, schedule: MarketSchedule) {
      const vendor = MARKET_VENDORS.find(candidate => candidate.id === vendorId);
      title.textContent = vendor?.name ?? 'Weekly Market';
      status.textContent = schedule.open
        ? `${schedule.weekday} market · Cash $${cash} · Health ${Math.round(current)}/${max}. Fresh food, eaten on the spot.`
        : schedule.marketDay
          ? `${schedule.weekday} is market day, but the stalls stand dawn through day only. Come back in the morning.`
          : `Today is ${schedule.weekday}. The market stands on Saturday, dawn through day — `
            + `next market in ${schedule.nextMarketInDays} ${schedule.nextMarketInDays === 1 ? 'day' : 'days'}.`;
      list.replaceChildren();
      if (vendor && schedule.open) {
        for (const item of vendor.items) {
          const row = make('li'), text = make('div'), label = make('strong'), description = make('small');
          const buy = make('button');
          label.textContent = item.name;
          description.textContent = `Restores ${item.heal} health.`;
          text.append(label, description);
          buy.type = 'button';
          buy.textContent = `Buy · $${item.price}`;
          buy.setAttribute('aria-label', `Buy ${item.name} for $${item.price}`);
          buy.disabled = cash < item.price || current >= max;
          buy.addEventListener('click', () => { if (panel.open && !buy.disabled) onBuy(item.id); });
          row.append(text, buy);
          list.append(row);
        }
      }
    },
    open(nextVendorId: string | null) {
      vendorId = nextVendorId;
      if (!panel.open) { notice(''); reset(); panel.showModal(); }
    },
    close() { if (panel.open) panel.close(); },
    notice,
    dispose() { if (panel.open) panel.close(); panel.remove(); },
  };
}
