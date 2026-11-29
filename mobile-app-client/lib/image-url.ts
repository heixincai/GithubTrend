export function proxiedImageUrl(src: string | undefined, fullName: string): string | undefined {
  if (!src || src.startsWith("data:") || src.startsWith("#")) return src;
  let resolved: URL;
  try {
    resolved = src.startsWith("//")
      ? new URL(`https:${src}`)
      : new URL(src);
  } catch {
    const clean = src.replace(/^\.\//, "").replace(/^\/+/, "");
    resolved = new URL(clean, `https://raw.githubusercontent.com/${fullName}/HEAD/`);
  }
  if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return undefined;
  return `/api/image?url=${encodeURIComponent(resolved.toString())}`;
}

export function resolvedReadmeLink(href: string | undefined, fullName: string): string | undefined {
  if (!href || href.startsWith("#")) return href;
  try {
    const resolved = new URL(href);
    return ["http:", "https:", "mailto:"].includes(resolved.protocol) ? resolved.toString() : undefined;
  } catch {
    if (href.startsWith("//")) return `https:${href}`;
    const clean = href.replace(/^\.\//, "").replace(/^\/+/, "");
    return `https://github.com/${fullName}/blob/HEAD/${clean}`;
  }
}
