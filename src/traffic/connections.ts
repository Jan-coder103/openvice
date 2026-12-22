/** Map-independent adjacency index for directed road connections. */
export function indexOutgoing<T>(items: readonly T[], source: (item: T) => string) {
  const next = new Map<string,T[]>();
  for (const item of items) {
    const key=source(item), list=next.get(key);
    if(list)list.push(item);else next.set(key,[item]);
  }
  return next;
}

/** Seeded decision stream: once per junction, never once per rendered frame. */
export function chooseConnection<T>(choices: readonly T[], actor: number, decision: number): T | undefined {
  if (!choices.length) return undefined;
  let hash = Math.imul(actor + 1, 0x9e3779b1) ^ Math.imul(decision + 1, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return choices[((hash ^ (hash >>> 16)) >>> 0) % choices.length];
}

