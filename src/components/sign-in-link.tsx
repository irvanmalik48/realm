"use client";

import { usePathname } from "next/navigation";
import type { AnchorHTMLAttributes, Ref } from "react";

/** Where to send a visitor to sign in, returning them to `path` afterwards. */
function signInHref(path?: string | null): string {
  return path && path !== "/"
    ? `/auth/sign-in?returnTo=${encodeURIComponent(path)}`
    : "/auth/sign-in";
}

/**
 * A link that goes straight to Realm Accounts. It is a plain anchor, not a Next.js Link:
 * /auth/sign-in is a route handler that leaves the site, so client-side navigation or
 * prefetching would only stop at an intermediate page.
 */
export function SignInLink({
  ref,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  ref?: Ref<HTMLAnchorElement>;
}) {
  const pathname = usePathname();
  return <a ref={ref} {...props} href={signInHref(pathname)} />;
}
