/**
 * Resolves a customer storefront path for both local dev (backoffice on :3001,
 * storefront on :3000) and production (same origin via reverse proxy).
 */
export function storefrontPath(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  const configured = process.env.NEXT_PUBLIC_STOREFRONT_URL?.replace(/\/$/, "");
  if (configured) return `${configured}${clean}`;

  if (typeof window !== "undefined" && window.location.port === "3001") {
    return `${window.location.protocol}//${window.location.hostname}:3000${clean}`;
  }

  return clean;
}
