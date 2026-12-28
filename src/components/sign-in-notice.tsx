"use client";

import { useEffect } from "react";
import { toast } from "@/hooks/use-toast";

const NOTICES: Record<string, string> = {
  failed: "The sign-in expired or was started in another tab. Try again.",
  unavailable: "Realm sign-in cannot be reached right now. Try again in a moment.",
};

/** Explains a failed sign-in, which lands on the home page with ?sign_in=<reason>. */
export function SignInNotice() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const description = NOTICES[url.searchParams.get("sign_in") ?? ""];
    if (!description) return;

    toast({ variant: "destructive", title: "Sign-in did not finish", description });
    url.searchParams.delete("sign_in");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  return null;
}
