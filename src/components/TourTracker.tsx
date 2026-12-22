"use client";

import { useEffect } from "react";
import { announceStop } from "@/scene/bus";

/**
 * Keeps the URL hash in step with the tour stop in the middle of the screen,
 * so refresh, sharing and back/forward land on the same stop. Uses
 * replaceState: scrolling never adds history entries.
 */
export function TourTracker() {
  useEffect(() => {
    const stops = Array.from(document.querySelectorAll<HTMLElement>("[data-stop]"));
    if (stops.length === 0) return;
    const first = stops[0].dataset.stop;

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const key = (e.target as HTMLElement).dataset.stop;
          if (!key) continue;
          const hash = `#${key}`;
          const hasHash = window.location.hash !== "";
          if (window.location.hash !== hash && (hasHash || key !== first)) {
            window.history.replaceState(window.history.state, "", hash);
          }
          announceStop(key);
        }
      },
      // A thin band across the middle of the viewport.
      { rootMargin: "-49% 0px -49% 0px" },
    );
    stops.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  return null;
}
