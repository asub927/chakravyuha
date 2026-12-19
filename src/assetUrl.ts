/** Resolve a public asset path against Vite's base so GitHub Pages subpaths work. */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "./";
  const trimmed = path.replace(/^\/+/, "");
  return base.endsWith("/") ? `${base}${trimmed}` : `${base}/${trimmed}`;
}
