/**
 * Sentinel mark: a rounded watch-window with two scan arcs sweeping from the lower-left corner
 * and a fixed point of attention. Geometric, single colour, legible at 16px.
 */
export function LogoMark({ size = 22, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" stroke="var(--accent)" strokeWidth="1.6" />
      <path d="M5.5 10.5a8 8 0 0 1 8 8" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M5.5 5.5a13 13 0 0 1 13 13" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
      <circle cx="6.2" cy="17.8" r="1.7" fill="var(--accent)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <LogoMark />
      <span style={{ fontWeight: 600, letterSpacing: "-0.02em", fontSize: 15 }}>Sentinel</span>
    </span>
  );
}
