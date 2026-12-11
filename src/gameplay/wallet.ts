export type Reward = Readonly<{ id: string; amount: number; label: string }>;
export type WalletSnapshot = Readonly<{ balance: number; notice: Reward | null }>;
const NOTICE_SECONDS = 3.5;

/** All amounts are whole in-game dollars. A completion ID can be credited only once. */
export function createWallet(initialBalance = 0, onTransaction = () => {}) {
  const credited = new Set<string>();
  let balance = Number.isSafeInteger(initialBalance) && initialBalance >= 0 ? initialBalance : 0, shownFor = 0;
  let notice: Reward | null = null;
  let snapshot: WalletSnapshot = { balance, notice };
  function publish() { snapshot = { balance, notice }; }
  return {
    credit(reward: Reward) {
      if (!reward.id.trim() || !reward.label.trim() || !Number.isSafeInteger(reward.amount) ||
        reward.amount <= 0 || !Number.isSafeInteger(balance + reward.amount) || credited.has(reward.id)) return false;
      credited.add(reward.id);
      balance += reward.amount;
      notice = { ...reward };
      shownFor = 0;
      publish();
      onTransaction();
      return true;
    },
    spend(amount: number) {
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > balance) return false;
      balance -= amount;
      publish();
      onTransaction();
      return true;
    },
    step(seconds: number) {
      if (notice && (shownFor += seconds) >= NOTICE_SECONDS) {
        notice = null;
        publish();
      }
    },
    snapshot: () => snapshot,
  };
}
