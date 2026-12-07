/**
 * Images that next/image must not optimise: remote URLs and the app's own API
 * routes, such as Marketplace listing images (/api/v1/marketplace/images/…).
 * Same rule as ProductCard and ProductGallery.
 */
export function isUnoptimizedImage(src: string): boolean {
  return src.startsWith("/api/") || /^https?:\/\//i.test(src);
}
