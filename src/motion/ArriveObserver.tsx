"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Arrive-on-scroll (AGENTS.md "Motion rules"): sets `data-arrived` on each `[data-arrive]` element the first time any part
 * of it is in view, or at once when it is already in view or above the screen, then stops watching it. IntersectionObserver
 * with threshold 0 only, no scroll listener. The start frames are in hl.css behind `.js` and no-preference motion, so
 * without this script, without IntersectionObserver or under reduced motion everything is already in its end state.
 * Renders nothing.
 */
export function ArriveObserver() {
  // A page change can keep this component mounted, so the elements are looked up again.
  const pathname = usePathname();
  useEffect(() => {
    const arrive = (el: Element) => el.setAttribute("data-arrived", "");
    const waiting = document.querySelectorAll("[data-arrive]:not([data-arrived])");
    if (typeof IntersectionObserver === "undefined") {
      waiting.forEach(arrive);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            arrive(entry.target);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0 },
    );
    waiting.forEach((el) => (el.getBoundingClientRect().top < window.innerHeight ? arrive(el) : observer.observe(el)));
    return () => observer.disconnect();
  }, [pathname]);
  return null;
}
