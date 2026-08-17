"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { ArrowUpRightIcon, CloseIcon, MenuIcon } from "@/components/ui/icons";
import { tournamentAreas } from "@/lib/navigation";
import styles from "./site-header.module.css";

export function SiteHeader() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const primaryAreas = tournamentAreas.slice(0, 4);
  const secondaryAreas = tournamentAreas.slice(4);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);

      if (event.key === "Tab") {
        const focusable = menuRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );

        if (!focusable || focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };

    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  return (
    <header className={styles.header}>
      <Link className={styles.brandLink} href="/" aria-label="MOVIFEST 2K26 — Home">
        <BrandMark />
      </Link>

      <div className={styles.eventStamp} aria-label="Data dell'evento: 3 settembre 2026">
        <span>03</span>
        <span>SET</span>
        <span>2026</span>
      </div>

      <nav className={styles.desktopNav} aria-label="Navigazione principale">
        {tournamentAreas.map((item) => (
          <Link
            href={item.href}
            key={item.href}
            aria-current={isCurrent(item.href) ? "page" : undefined}
            data-live={item.isLive || undefined}
          >
            {item.isLive ? <span className={styles.liveDot} aria-hidden="true" /> : null}
            {item.label}
          </Link>
        ))}
      </nav>

      <Link className={styles.liveLink} href="/live" aria-current={isCurrent("/live") ? "page" : undefined}>
        <span className={styles.liveDot} /> Live center
        <ArrowUpRightIcon />
      </Link>

      <button
        className={styles.menuButton}
        type="button"
        aria-label="Apri il menu"
        aria-expanded={isOpen}
        aria-controls="mobile-menu"
        onClick={() => setIsOpen(true)}
      >
        <MenuIcon />
      </button>

      {isOpen ? (
        <div className={styles.mobileMenu} id="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu principale" ref={menuRef}>
          <div className={styles.mobileMenuTop}>
            <BrandMark inverse />
            <button ref={closeButtonRef} type="button" aria-label="Chiudi il menu" onClick={() => setIsOpen(false)}>
              <CloseIcon />
            </button>
          </div>

          <nav className={styles.mobileNav} aria-label="Navigazione mobile">
            <div className={styles.primaryLinks}>
              {primaryAreas.map((item) => (
                <Link
                  href={item.href}
                  key={item.href}
                  onClick={() => setIsOpen(false)}
                  aria-current={isCurrent(item.href) ? "page" : undefined}
                >
                  <span>{item.index}</span>
                  {item.label}
                  <ArrowUpRightIcon />
                </Link>
              ))}
            </div>

            <div className={styles.secondaryGroup}>
              <p>Side events + community</p>
              <div className={styles.secondaryLinks}>
                {secondaryAreas.map((item) => (
                  <Link
                    href={item.href}
                    key={item.href}
                    onClick={() => setIsOpen(false)}
                    aria-current={isCurrent(item.href) ? "page" : undefined}
                  >
                    <span>{item.index}</span>
                    <strong>{item.label}</strong>
                    <ArrowUpRightIcon />
                  </Link>
                ))}
              </div>
            </div>
          </nav>

          <div className={styles.mobileMenuFoot}>
            <span>3V3 OPEN</span>
            <span>03.09.26</span>
            <span>9 MIN / 21 PTS</span>
          </div>
        </div>
      ) : null}
    </header>
  );
}
