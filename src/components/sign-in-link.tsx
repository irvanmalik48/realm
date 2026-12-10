"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AnchorHTMLAttributes, Ref } from "react";

/**
 * A sign-in link. It opens /login, which shows a "taking you to Realm Accounts" screen
 * right away and then leaves for Realm Accounts, returning here afterwards.
 */
export function SignInLink({
  ref,
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  ref?: Ref<HTMLAnchorElement>;
}) {
  const pathname = usePathname();
  const href =
    pathname && pathname !== "/" && pathname !== "/login"
      ? `/login?from=${encodeURIComponent(pathname)}`
      : "/login";
  return (
    <Link
      ref={ref}
      {...props}
      href={href}
      prefetch={false}
      transitionTypes={["nav-forward"]}
    />
  );
}
