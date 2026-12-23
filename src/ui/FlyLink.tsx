"use client";

import type { ReactNode, Ref } from "react";
import { setShared } from "@/flight/state";

/**
 * A link to a stop. With the flight running, choosing it flies there; without
 * it, it is an ordinary link to that stop's page. Hovering or focusing a link
 * to a project lights its landmark.
 */
export function FlyLink({ stop, href, project, className, ref, children }: { stop: string; href: string; project?: string; className?: string; ref?: Ref<HTMLAnchorElement>; children: ReactNode }) {
  const light = project ? () => setShared({ highlight: project }) : undefined;
  const unlight = project ? () => setShared({ highlight: null }) : undefined;
  return (
    <a ref={ref} href={href} data-fly={stop} className={className} onPointerEnter={light} onPointerLeave={unlight} onFocus={light} onBlur={unlight}>
      {children}
    </a>
  );
}
