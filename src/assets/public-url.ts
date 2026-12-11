/** Resolve catalog paths against Vite's deployment base, or root in Node fixtures. */
export function publicAssetUrl(path: string): string {
  const base = typeof import.meta.env === 'undefined' ? '/' : import.meta.env.BASE_URL;
  return base + path.replace(/^\/+/, '');
}
