"use client";

import { useEffect, useState } from "react";

/**
 * True once the window's load event has fired. Images that are on the first screen but are not its main photo (the item page's
 * thumbnails) wait for it, so they never share the network with the page's largest image.
 */
export function usePageLoaded(): boolean {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const done = () => setLoaded(true);
    if (document.readyState === "complete") {
      const timer = window.setTimeout(done, 0);
      return () => window.clearTimeout(timer);
    }
    window.addEventListener("load", done, { once: true });
    return () => window.removeEventListener("load", done);
  }, []);
  return loaded;
}
