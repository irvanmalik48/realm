import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectionalTransition } from "@/components/directional-transition";
import { SignInRedirect } from "@/components/sign-in-redirect";
import { safeReturnTo } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

type SearchParams = Promise<{ from?: string }>;

async function Redirect({ searchParams }: { searchParams: SearchParams }) {
  const { from } = await searchParams;
  const returnTo = safeReturnTo(from);
  return (
    <SignInRedirect
      href={
        returnTo === "/"
          ? "/auth/sign-in"
          : `/auth/sign-in?returnTo=${encodeURIComponent(returnTo)}`
      }
    />
  );
}

// Signing in happens at Realm Accounts; this page shows where you're going on the way.
export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <DirectionalTransition>
      <div>
        <Suspense fallback={<SignInRedirect href="/auth/sign-in" />}>
          <Redirect searchParams={searchParams} />
        </Suspense>
      </div>
    </DirectionalTransition>
  );
}
