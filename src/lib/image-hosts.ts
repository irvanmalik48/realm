/**
 * Remote hosts whose images go through the image optimizer. Images from any other host
 * still show, straight from their source, so the optimizer is no open proxy.
 */
export const OPTIMIZED_IMAGE_HOSTS = [
  "images.unsplash.com",
  "api.irvanma.eu.org",
];

export function isOptimizable(src: string): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  const url = URL.parse(src);
  return (
    url?.protocol === "https:" &&
    !url.port &&
    OPTIMIZED_IMAGE_HOSTS.includes(url.hostname)
  );
}
