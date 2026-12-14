"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { NavClock, NavEngrave } from "@/components/nav-clock";
import { EngraveFilters } from "@/components/engrave-filters";
import { NavModes, NavSpacers } from "@/components/nav-modes";
import { StoneMarginGrid } from "@/components/stone-margin";
import { ThemeSwitch } from "@/components/theme-switch";
import { APP_NAME } from "@/lib/constants";

/** The nav is short on purpose: the wall, what it is, and the day's clock. */
const NAV = [
  { href: "/history", label: "History" },
  { href: "/monument", label: "Monument" },
  { href: "/about", label: "About" },
];

const FOOTER_NAV = [
  { href: "/wall", label: "Current Wall" },
  { href: "/watch", label: "Watch" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/about#safety", label: "Safety" },
  { href: "/archive", label: "Archive" },
  { href: "/monument", label: "Monument" },
  { href: "/records", label: "Records" },
  { href: "/about#feedback", label: "Feedback" },
];

export function SiteShell({
  children,
}: {
  children: React.ReactNode;
  simulation?: boolean;
}) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const isCertificate = pathname.startsWith("/certificate");
  const isRandom = pathname === "/wall/random" || pathname.endsWith("/random");
  const isStream = pathname.startsWith("/watch/stream");
  const isHome = pathname === "/";
  const isWallCanvas = isHome || pathname === "/monument";
  const isFramedWall = pathname === "/wall" || /^\/archive\/[^/]+$/.test(pathname);
  const readingScroll = !isWallCanvas && !isAdmin && !isStream && !isRandom && !isCertificate;
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    const header = headerRef.current;
    if (!readingScroll || !scroll || !header) return;
    const update = () => scroll.style.setProperty("--measured-nav-height", `${header.offsetHeight}px`);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, [readingScroll]);

  useEffect(() => {
    const scroll = scrollRef.current;
    const page = pageRef.current;
    if (!readingScroll || !scroll || !page) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void import("perfect-scrollbar").then(({ default: PerfectScrollbar }) => {
      if (cancelled) return;
      const scrollbar = new PerfectScrollbar(scroll, {
        handlers: ["click-rail", "drag-thumb"],
        suppressScrollX: true,
        minScrollbarLength: 36,
      });
      const observer = new ResizeObserver(() => scrollbar.update());
      observer.observe(scroll);
      observer.observe(page);
      dispose = () => {
        observer.disconnect();
        scrollbar.destroy();
      };
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [readingScroll]);
  // pages already built of stones; every other page is carved on one great stone
  const stoneNative =
    isWallCanvas ||
    ["/about", "/engrave", "/history"].includes(pathname) ||
    pathname.startsWith("/watch") ||
    isRandom;
  const isArchive =
    pathname.startsWith("/archive") ||
    pathname.startsWith("/monument") ||
    pathname === "/records" ||
    pathname.startsWith("/records/");

  if (isAdmin || isStream) {
    return <>{children}</>;
  }

  const page = (
    <div ref={pageRef} className="flex min-h-dvh flex-col" data-mode={isArchive ? "archive" : "live"}>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-paper focus:px-3 focus:py-2 focus:text-void"
      >
        Skip to content
      </a>
      {!isCertificate ? (
        <header ref={headerRef} className="site-header sticky top-0 z-40">
          <div className="site-header-inner">
            <div className="site-nav-actions">
              <NavSpacers side="left" />
              <Link href="/" className="wordmark" aria-current={isHome ? "page" : undefined}>
                <span className="wordmark-inscription">{APP_NAME}</span>
              </Link>
              <NavEngrave />
              <NavModes />
            </div>
            <div className="site-nav-centre">
              <NavClock />
            </div>
            <div className="site-nav-destinations">
              <nav aria-label="Primary" className="site-nav">
                {NAV.map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={pathname === href ? "page" : undefined}
                    data-active={pathname === href || pathname.startsWith(`${href}/`)}
                    className="nav-link"
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="site-header-theme">
                <ThemeSwitch />
              </div>
              <NavSpacers side="right" />
            </div>
          </div>
        </header>
      ) : null}
      <EngraveFilters />
      <div id="content" className="flex flex-1 flex-col">
        {stoneNative ? (
          children
        ) : isFramedWall || !readingScroll ? (
          <div className="stone-frame">
            <div className="stone-tablet on-stone">{children}</div>
          </div>
        ) : (
          <StoneMarginGrid>
            <div className="stone-tablet on-stone">{children}</div>
          </StoneMarginGrid>
        )}
      </div>
      {readingScroll ? (
        <footer className="site-footer">
          <div className="site-footer-inner">
            <p className="site-footer-motto">One week. One dollar. One sentence.</p>
            <nav className="site-footer-nav" aria-label="Footer">
              {FOOTER_NAV.map(({ href, label }) => (
                <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </footer>
      ) : null}
    </div>
  );

  return readingScroll ? <div ref={scrollRef} className="reading-scroll">{page}</div> : page;
}
