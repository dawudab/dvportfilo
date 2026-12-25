"use client";

import { useLayoutEffect, useRef, useState } from "react";
import styles from "./Pager.module.css";

/**
 * A page whose text may run longer than the desktop main display. There the
 * text flows into screen-sized columns, shown one at a time with Back and
 * Next; nothing scrolls inside the screen. On phones and in the text version
 * it is plain flow, and the page scrolls.
 */
export function Pager({ children }: { children: React.ReactNode }) {
  const flow = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(1);
  const [at, setAt] = useState(0);

  useLayoutEffect(() => {
    const el = flow.current!;
    const measure = () => {
      const width = el.clientWidth + parseFloat(getComputedStyle(el).columnGap || "0");
      setCount(width > 0 ? Math.max(1, Math.round((el.scrollWidth + parseFloat(getComputedStyle(el).columnGap || "0")) / width)) : 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const page = Math.min(at, count - 1);
  // Focus moving onto a link on another page turns to that page.
  const follow = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = flow.current!;
    if (!(e.target instanceof HTMLElement) || !el.contains(e.target)) return;
    e.currentTarget.scrollLeft = 0;
    const width = el.clientWidth + parseFloat(getComputedStyle(el).columnGap || "0");
    if (width > 0) setAt(Math.floor(e.target.offsetLeft / width));
  };
  return (
    <div className={styles.pager} onFocus={follow}>
      <div ref={flow} className={styles.flow} style={{ "--at": page } as React.CSSProperties}>
        {children}
      </div>
      {count > 1 && (
        <p className={styles.turn} data-flight-only>
          <button type="button" disabled={page === 0} onClick={() => setAt(page - 1)}>
            Back
          </button>
          <span>
            {page + 1} / {count}
          </span>
          <button type="button" disabled={page === count - 1} onClick={() => setAt(page + 1)}>
            Next
          </button>
        </p>
      )}
    </div>
  );
}
