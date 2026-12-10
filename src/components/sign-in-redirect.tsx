"use client";

import { ArrowRight, KeyRound, Loader2, Newspaper } from "lucide-react";
import { useEffect, useState } from "react";

const DELAY_MS = 700;

/**
 * "Taking you to Realm Accounts" screen shown on /login. It forwards on its own after a
 * moment; the link is there for anyone whose browser blocks scripts.
 */
export function SignInRedirect({ href }: { href: string }) {
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setStarted(true));
    const timer = window.setTimeout(
      () => window.location.replace(href),
      DELAY_MS,
    );
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [href]);

  return (
    <section style={{ minHeight: "80dvh" }}
      className="relative isolate flex w-full items-center justify-center overflow-hidden px-6 py-20">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-primary/10 via-transparent to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: "radial-gradient(currentColor 1px, transparent 1px)",
          backgroundSize: "18px 18px",
          opacity: 0.06,
          maskImage:
            "radial-gradient(ellipse at center, black 35%, transparent 75%)",
        }}
      />

      <div className="flex w-full max-w-sm flex-col items-center gap-8 text-center animate-in fade-in zoom-in-95 duration-500">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl border border-border bg-card shadow-lg">
            <Newspaper className="size-6" aria-hidden />
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <span className="size-1 animate-pulse rounded-full bg-current" />
            <span
              className="size-1 animate-pulse rounded-full bg-current"
              style={{ animationDelay: "150ms" }}
            />
            <span
              className="size-1 animate-pulse rounded-full bg-current"
              style={{ animationDelay: "300ms" }}
            />
          </span>
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <KeyRound className="size-6" aria-hidden />
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Signing in to realm.
          </h1>
          <p className="text-sm text-muted-foreground text-pretty">
            Taking you to Realm Accounts. Sign in once there and you can comment
            and react here, and use every other Realm app.
          </p>
        </div>

        <div className="h-1 w-48 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary ease-out"
            style={{
              width: started ? "100%" : "0%",
              transitionProperty: "width",
              transitionDuration: `${DELAY_MS}ms`,
            }}
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          <output>Redirecting…</output>
        </div>

        <a
          href={href}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80 underline-offset-4 hover:text-foreground hover:underline"
        >
          Continue now
          <ArrowRight className="size-3.5" aria-hidden />
        </a>
      </div>
    </section>
  );
}
