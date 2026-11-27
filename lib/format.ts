import { DATA_NOW } from "@/lib/data/constants";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

const toMs = (t: number | string) => (typeof t === "number" ? t : Date.parse(t));

/** All times render in UTC so server and browser markup always agree, and operators across regions read one clock. */
export function formatDateTime(t: number | string): string {
  const d = new Date(toMs(t));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function formatDay(t: number | string): string {
  const d = new Date(toMs(t));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function formatTime(t: number | string): string {
  const d = new Date(toMs(t));
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Relative to the dataset clock, not the wall clock, so the seeded universe stays coherent. */
export function formatRelative(t: number | string, now = DATA_NOW): string {
  const diff = now - toMs(t);
  if (diff < 60_000) return "just now";
  const m = Math.round(diff / 60_000);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return `${m}m ${pad(s)}s`;
  return `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
}

export function formatSize(gb: number): string {
  if (gb >= 1024) return `${(gb / 1024).toFixed(2)} TB`;
  if (gb >= 100) return `${Math.round(gb)} GB`;
  return `${gb.toFixed(1)} GB`;
}

export function formatPercent(v: number, digits = 1): string {
  return `${(v * 100).toFixed(digits)}%`;
}

export function formatInt(n: number): string {
  return n.toLocaleString("en-US");
}
