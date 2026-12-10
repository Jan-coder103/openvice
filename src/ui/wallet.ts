import type { WalletSnapshot } from '../gameplay/wallet.ts';
import './wallet.css';

const dollars = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:0});
export function createWalletView(host: HTMLElement) {
  const footer = document.createElement('div');
  footer.className = 'game-wallet';
  const label = document.createElement('span');
  label.textContent = 'Cash';
  const balance = document.createElement('span');
  balance.id = 'wallet-balance';
  footer.append(label, balance);
  (host.querySelector('.game-minimap-shell') ?? host).append(footer);
  const notice = document.createElement('p');
  notice.className = 'game-reward';
  notice.setAttribute('role','status');
  notice.hidden = true;
  host.append(notice);
  let previous: WalletSnapshot|undefined;
  return {
    update(state: WalletSnapshot) {
      if (previous === state) return;
      previous = state;
      balance.textContent = dollars.format(state.balance);
      notice.textContent = state.notice ? `+${dollars.format(state.notice.amount)} · ${state.notice.label}` : '';
      notice.hidden = !state.notice;
    },
    dispose() { notice.remove(); footer.remove(); },
  };
}
