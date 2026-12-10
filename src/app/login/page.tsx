import type { Metadata } from "next";
import { SignInRedirect } from "@/components/sign-in-redirect";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

// Signing in happens at Realm Accounts; this page shows where you're going on the way.
export default function LoginPage() {
  return <SignInRedirect href="/auth/sign-in" />;
}
