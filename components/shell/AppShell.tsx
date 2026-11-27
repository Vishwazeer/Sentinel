"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AskSentinel } from "@/components/ask/AskSentinel";
import { useAsk } from "@/components/ask/AskContext";
import { CommandPalette, type PaletteItem } from "@/components/ui/CommandPalette";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Kbd } from "@/components/ui/Chip";
import { LogoMark } from "@/components/ui/Logo";
import { WorkloadDrawer } from "@/components/workload/WorkloadDrawer";
import { getWorkloads } from "@/lib/data/dataset";
import { KIND_LABEL, REGION_META } from "@/lib/data/constants";
import { formatDateTime } from "@/lib/format";
import { DATA_NOW } from "@/lib/data/constants";
import { useOverviewQuery } from "@/lib/graphql/generated";
import { usePreferences } from "./Preferences";
import { useWorkloadLink } from "./useWorkloadLink";
import styles from "./AppShell.module.css";

const NAV: { href: string; label: string; icon: IconName; key: string }[] = [
  { href: "/", label: "Overview", icon: "overview", key: "o" },
  { href: "/jobs", label: "Backup jobs", icon: "jobs", key: "j" },
  { href: "/anomalies", label: "Anomalies", icon: "anomalies", key: "a" },
  { href: "/settings", label: "Settings", icon: "settings", key: "s" },
];

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const prefs = usePreferences();
  const ask = useAsk();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const pendingG = useRef<number>(0);
  const { data } = useOverviewQuery();
  const openAnomalies = data?.overview.openAnomalies;

  useEffect(() => setNavOpen(false), [pathname]);

  const focusSearch = useCallback(() => {
    const local = document.querySelector<HTMLInputElement>("[data-search-target]");
    (local ?? ask.inputRef.current)?.focus();
  }, [ask.inputRef]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") {
        e.preventDefault();
        focusSearch();
        return;
      }
      if (e.key === "g") {
        pendingG.current = Date.now();
        return;
      }
      if (Date.now() - pendingG.current < 900) {
        const item = NAV.find((n) => n.key === e.key);
        pendingG.current = 0;
        if (item) {
          e.preventDefault();
          router.push(item.href);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusSearch, router]);

  const workloadLink = useWorkloadLink();

  const getItems = useCallback(
    (q: string): PaletteItem[] => {
      const needle = q.toLowerCase();
      const items: PaletteItem[] = [];
      if (q.length > 2) {
        items.push({
          id: "ask",
          group: "Ask Sentinel",
          icon: "prompt",
          label: `Ask: ${q}`,
          hint: "filters jobs",
          onSelect: () => void ask.submit(q),
        });
      }
      const nav = NAV.filter((n) => !needle || n.label.toLowerCase().includes(needle)).map<PaletteItem>((n) => ({
        id: `nav-${n.href}`,
        group: "Go to",
        icon: n.icon,
        label: n.label,
        hint: `g ${n.key}`,
        onSelect: () => router.push(n.href),
      }));
      const actions = ([
        {
          id: "theme",
          group: "Preferences",
          icon: prefs.theme === "dark" ? "sun" : "moon",
          label: prefs.theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
          onSelect: prefs.toggleTheme,
        },
        {
          id: "density",
          group: "Preferences",
          icon: "jobs",
          label: prefs.density === "compact" ? "Use comfortable density" : "Use compact density",
          onSelect: () => prefs.setDensity(prefs.density === "compact" ? "comfortable" : "compact"),
        },
      ] satisfies PaletteItem[]).filter((a) => !needle || a.label.toLowerCase().includes(needle)) as PaletteItem[];
      const workloads = needle.length >= 2
        ? getWorkloads()
            .filter((w) => w.name.toLowerCase().includes(needle) || w.id.includes(needle))
            .slice(0, 6)
            .map<PaletteItem>((w) => ({
              id: `wl-${w.id}`,
              group: "Workloads",
              icon: w.kind === "DATABASE" ? "database" : w.kind === "SAAS" ? "cloud" : "server",
              label: w.name,
              hint: `${KIND_LABEL[w.kind]}, ${REGION_META[w.region].name}`,
              onSelect: () => workloadLink.open(w.id),
            }))
        : [];
      return [...items, ...nav, ...workloads, ...actions];
    },
    [ask, router, prefs, workloadLink],
  );

  return (
    <div className={styles.shell}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className={`${styles.sidebar} ${navOpen ? styles.sidebarOpen : ""}`} aria-label="Primary">
        <Link href="/" className={styles.brand} aria-label="Sentinel overview">
          <LogoMark size={22} />
          <span className={styles.brandText}>
            <span className={styles.brandName}>Sentinel</span>
            <span className={styles.brandKicker}>Cyber-resilience console</span>
          </span>
        </Link>
        <nav className={styles.nav}>
          {NAV.map((n) => {
            const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} className={styles.navItem} aria-current={active ? "page" : undefined}>
                <Icon name={n.icon} size={16} />
                <span>{n.label}</span>
                {n.href === "/anomalies" && openAnomalies ? <span className={`${styles.navCount} mono`}>{openAnomalies}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className={styles.sideFooter}>
          <p className={styles.clockLabel}>Reference clock</p>
          <p className={`${styles.clock} mono`}>{formatDateTime(DATA_NOW)} UTC</p>
          <p className={styles.clockNote}>Seeded dataset: 500 workloads, 100,000 jobs, 4 regions.</p>
        </div>
      </aside>
      {navOpen ? <button className={styles.scrim} aria-label="Close navigation" onClick={() => setNavOpen(false)} /> : null}

      <div className={styles.main}>
        <header className={styles.topbar}>
          <button className={styles.menu} aria-label={navOpen ? "Close navigation" : "Open navigation"} aria-expanded={navOpen} onClick={() => setNavOpen((o) => !o)}>
            <Icon name="menu" size={18} />
          </button>
          <AskSentinel />
          <div className={styles.topActions}>
            <button className={styles.paletteButton} onClick={() => setPaletteOpen(true)} aria-label="Open command palette" aria-keyshortcuts="Control+K Meta+K">
              <Icon name="command" size={14} />
              <span className={styles.paletteText}>Commands</span>
              <Kbd>Ctrl K</Kbd>
            </button>
            <button
              className={styles.iconButton}
              onClick={prefs.toggleTheme}
              aria-label={prefs.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              data-testid="theme-toggle"
            >
              <Icon name={prefs.theme === "dark" ? "sun" : "moon"} size={16} />
            </button>
          </div>
        </header>
        <main id="main" className={styles.content} tabIndex={-1}>
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} getItems={getItems} placeholder="Go to a page, find a workload, or ask a question" />
      <Suspense fallback={null}>
        <WorkloadDrawer />
      </Suspense>
    </div>
  );
}
