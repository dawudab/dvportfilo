"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Instruments } from "./Instruments";
import styles from "./SiteHeader.module.css";

const links: { href: string; label: string; short?: string }[] = [
  { href: "/", label: "Home" },
  { href: "/projects/", label: "Projects" },
  { href: "/about/", label: "About Derrick", short: "About" },
];

/** The canopy bar. Plain navigation that works with or without the flight. */
export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const norm = pathname.endsWith("/") ? pathname : `${pathname}/`;

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand} aria-label="DV Labs Flight Deck, home">
          <span className={styles.mark} aria-hidden="true" />
          <span className={`pixel-label ${styles.name}`}>DV Labs</span>
          <span className={`pixel-label ${styles.sub}`}>Flight Deck</span>
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          <ul>
            {links.map((l) => {
              const current = l.href === "/" ? norm === "/" : norm.startsWith(l.href);
              return (
                <li key={l.href}>
                  <Link href={l.href} aria-current={current ? "page" : undefined}>
                    {l.short ? (
                      <>
                        {l.short}
                        <span className={styles.long}>{"\u00a0"}{l.label.slice(l.short.length + 1)}</span>
                      </>
                    ) : (
                      l.label
                    )}
                  </Link>
                </li>
              );
            })}
            <li>
              <a href="#contact" className={styles.contact}>
                Contact
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <div className={styles.instruments}>
        <Instruments />
      </div>
    </header>
  );
}
