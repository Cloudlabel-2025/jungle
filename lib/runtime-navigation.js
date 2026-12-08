// Isolation belongs to an HTML document. A client-side route change cannot
// upgrade a non-isolated dashboard into a WebContainer-capable document.
export function runtimeDocumentHref(href) {
  const pathname = typeof href === "string" ? href.split(/[?#]/, 1)[0] : href?.pathname;
  if (!/^(?:\/c\/[a-z0-9]+(?:-[a-z0-9]+)*)?\/(?:gamer\/ide|code-studio)\/?$/.test(pathname || "")) return null;
  if (typeof href === "string") return href;
  if (href.host || href.hostname || href.protocol) return null;
  const query = new URLSearchParams();
  if (href.query && typeof href.query === "object")
    for (const [key, value] of Object.entries(href.query))
      for (const entry of Array.isArray(value) ? value : [value])
        if (entry !== undefined && entry !== null) query.append(key, String(entry));
  const search = typeof href.query === "string" ? href.query.replace(/^\?/, "") : query.toString();
  const hash = href.hash ? `#${String(href.hash).replace(/^#/, "")}` : "";
  return `${pathname}${search ? `?${search}` : ""}${hash}`;
}
