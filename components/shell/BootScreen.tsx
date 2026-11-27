"use client";

import { useEffect } from "react";

/**
 * The boot screen markup is server-rendered in the root layout so it paints before any JS.
 * This component only retires it: after hydration (and a short minimum so it never flickers),
 * it fades out and is remembered for the session.
 */
export function BootScreen() {
  useEffect(() => {
    const el = document.getElementById("boot");
    if (!el || document.documentElement.hasAttribute("data-booted")) return;
    const elapsed = performance.now();
    const wait = Math.max(0, 900 - elapsed);
    const t = setTimeout(() => {
      el.classList.add("is-done");
      try {
        sessionStorage.setItem("sentinel.booted", "1");
      } catch {
        /* ignore */
      }
    }, wait);
    return () => clearTimeout(t);
  }, []);
  return null;
}

export function BootMarkup() {
  return (
    <div id="boot" aria-hidden="true">
      <div className="boot-inner">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
          <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" stroke="var(--border-strong)" strokeWidth="1.4" />
          <path className="boot-arc" d="M5.5 10.5a8 8 0 0 1 8 8" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" />
          <path className="boot-arc a2" d="M5.5 5.5a13 13 0 0 1 13 13" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
          <circle className="boot-dot" cx="6.2" cy="17.8" r="1.7" fill="var(--accent)" />
        </svg>
        <span className="boot-word">
          Sentinel
          <span className="boot-sub">Checking 500 workloads</span>
        </span>
      </div>
    </div>
  );
}
