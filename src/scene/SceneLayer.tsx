"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { SceneController } from "./controller";
import styles from "./SceneLayer.module.css";

/**
 * The scene behind every page: one fixed canvas, decorative only.
 * The canvas code and GSAP load after the page content, and nothing on the
 * page depends on them. If they fail, the page is unchanged.
 */
export function SceneLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  const controller = useRef<SceneController | null>(null);
  const pathname = usePathname();
  const firstPath = useRef(pathname);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let disposed = false;
    (async () => {
      try {
        const [{ gsap }, { ScrollTrigger }, { SceneController }] = await Promise.all([
          import("gsap"),
          import("gsap/ScrollTrigger"),
          import("./controller"),
        ]);
        if (disposed) return;
        gsap.registerPlugin(ScrollTrigger);
        controller.current = new SceneController(canvas, gsap, ScrollTrigger);
        // Wait a frame so layout (and any #anchor scroll) has settled.
        requestAnimationFrame(() => controller.current?.routeChanged(true));
      } catch (err) {
        canvas.dataset.ready = "false";
        console.warn("Scene unavailable", err);
      }
    })();
    return () => {
      disposed = true;
      controller.current?.destroy();
      controller.current = null;
    };
  }, []);

  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = pathname;
    // The new page's DOM is committed; give it a frame to lay out.
    requestAnimationFrame(() => controller.current?.routeChanged(false));
  }, [pathname]);

  return <canvas ref={ref} className={styles.canvas} aria-hidden="true" />;
}
