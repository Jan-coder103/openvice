/**
 * F147 Play-list loading for saved maps only. The original world entry
 * is rendered by the menu itself, synchronously and independently of
 * city storage, so a storage failure can never block starting it.
 * A generation guard drops late responses: a load that resolves after
 * the list was closed or reopened must not mutate the newer list.
 */
export interface PlayEntry {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
  readonly disabled?: boolean;
  readonly reason?: string;
}
export type PlayListState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly entries: readonly PlayEntry[] }
  | { readonly kind: 'error'; readonly error: unknown };

export function createPlayListLoader(
  load: () => Promise<readonly PlayEntry[]>,
  onState: (state: PlayListState) => void,
) {
  let generation = 0;
  async function open(): Promise<void> {
    const current = ++generation;
    onState({ kind: 'loading' });
    try {
      const entries = await load();
      if (current === generation) onState({ kind: 'ready', entries });
    } catch (error) {
      if (current === generation) onState({ kind: 'error', error });
    }
  }
  return {
    open,
    /** Invalidate any in-flight load; its response is dropped. */
    close(): void { generation++; },
  };
}
