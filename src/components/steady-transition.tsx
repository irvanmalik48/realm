"use client";

import { useEffect } from "react";

/**
 * Lets a page transition play to its end. React cancels it as soon as anything updates the
 * page at once, and menus, panels and tooltips do that when they finish closing, often just
 * after the click that opened the next page. By then the next page is already in place, so
 * there is nothing left to wait for and the update can happen under the animation.
 */
export function SteadyTransition() {
  useEffect(() => {
    if (!("startViewTransition" in document)) return;
    const start = document.startViewTransition;
    document.startViewTransition = (...args) => {
      const transition = start.apply(document, args);
      const skip = transition.skipTransition.bind(transition);
      let updated = false;
      transition.updateCallbackDone.then(
        () => {
          updated = true;
        },
        () => {},
      );
      transition.skipTransition = () => {
        if (!updated) skip();
      };
      return transition;
    };
    return () => {
      document.startViewTransition = start;
    };
  }, []);

  return null;
}
