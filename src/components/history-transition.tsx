"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef } from "react";

const DISTANCE = 32;

function SlideIn() {
  const pathname = usePathname();
  const offset = useRef(0);

  useEffect(() => {
    if (!("navigation" in window)) return;
    const { navigation } = window;
    const onEntryChange = (event: NavigationCurrentEntryChangeEvent) => {
      // Next.js replaces the entry with itself while it renders the page
      if (event.navigationType === "replace") return;
      const to = navigation.currentEntry?.index ?? 0;
      offset.current =
        event.navigationType === "traverse"
          ? Math.sign(to - event.from.index) * DISTANCE
          : 0;
    };
    // A swipe on a phone or touchpad has already moved the page
    const onPopState = (event: PopStateEvent) => {
      if (event.hasUAVisualTransition) offset.current = 0;
    };
    navigation.addEventListener("currententrychange", onEntryChange);
    window.addEventListener("popstate", onPopState, { capture: true });
    return () => {
      navigation.removeEventListener("currententrychange", onEntryChange);
      window.removeEventListener("popstate", onPopState, { capture: true });
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once for every new page
  useLayoutEffect(() => {
    const from = offset.current;
    offset.current = 0;
    if (!from) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Next.js keeps the pages left behind in the document, hidden
    const page = [...document.querySelectorAll("main")].find((main) =>
      main.checkVisibility(),
    );
    // The old page is already gone, so this one starts out visible: from nothing, it would blink
    page?.animate(
      [
        { opacity: 0.4, translate: `${from}px` },
        { opacity: 1, translate: "0" },
      ],
      { duration: 240, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
  }, [pathname]);

  return null;
}

/**
 * Slides pages in for the browser's own back and forward buttons. React leaves those out
 * of its view transitions, because the page has to be there at once for the browser to
 * restore the scroll position. So only the new page moves, and nothing waits for it.
 */
export function HistoryTransition() {
  return (
    // Pages built in advance do not know their path yet
    <Suspense fallback={null}>
      <SlideIn />
    </Suspense>
  );
}
