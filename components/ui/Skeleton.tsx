import type { CSSProperties } from "react";
import styles from "./Skeleton.module.css";

export function Skeleton({ width = "100%", height = 12, radius, style, className }: { width?: number | string; height?: number | string; radius?: number; style?: CSSProperties; className?: string }) {
  return <span aria-hidden="true" className={`${styles.skeleton} ${className ?? ""}`} style={{ width, height, borderRadius: radius, ...style }} />;
}

/** Wraps a group of skeletons with a single accessible "loading" announcement. */
export function SkeletonGroup({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
