"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Arrive-on-scroll (AGENTS.md "Motion rules"): sets `data-arrived` on each `[data-arrive]` element the first time any part
 * of it is in view, or at once when it is already in view or above the screen, then stops watching it. IntersectionObserver
 * with threshold 0 and a MutationObserver for elements added later (Edit mode, try-it); no scroll listener. The start frames
 * in hl.css exist only under the `hl-arrive` class on <html>, which this effect sets after it has released what is already
 * in view (same task, so no flash). If this never runs, nothing is hidden. Under reduced motion the CSS does nothing.
 * Renders nothing.
 */
export function ArriveObserver() {
  // A page change can keep this component mounted, so the elements are looked up again.
  const pathname = usePathname();
  useEffect(() => {
    const arrive = (el: Element) => el.setAttribute("data-arrived", "");
    if (typeof IntersectionObserver === "undefined") return; // never hide what cannot be released
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            arrive(entry.target);
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0 },
    );
    const watch = (el: Element) => {
      if (el.hasAttribute("data-arrived")) return;
      if (el.getBoundingClientRect().top < window.innerHeight) arrive(el);
      else io.observe(el);
    };
    const scan = (root: ParentNode) => {
      if (root instanceof Element && root.matches("[data-arrive]")) watch(root);
      root.querySelectorAll("[data-arrive]").forEach(watch);
    };
    scan(document);
    document.documentElement.classList.add("hl-arrive");
    const mo = new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach((node) => node instanceof Element && scan(node));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);
  return null;
}
