/** Count unique buffers; several typed-array views may own the same bytes. */
export function mapBuffers(value: unknown): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>(), seen = new Set<object>();
  function visit(item: unknown) {
    if (!item || typeof item !== 'object' || seen.has(item)) return;
    if (item instanceof ArrayBuffer) { buffers.add(item); return; }
    if (ArrayBuffer.isView(item)) {
      if (item.buffer instanceof ArrayBuffer) buffers.add(item.buffer);
      return;
    }
    seen.add(item);
    if (item instanceof Map) for (const [k,v] of item) { visit(k); visit(v); }
    else for (const value of Object.values(item)) visit(value);
  }
  visit(value);
  return [...buffers];
}
