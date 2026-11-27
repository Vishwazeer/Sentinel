"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { formatDay, formatInt, formatPercent } from "@/lib/format";
import { useElementWidth } from "@/lib/hooks/useElementWidth";
import styles from "./TrendChart.module.css";

export interface TrendDatum {
  date: string;
  succeeded: number;
  warning: number;
  failed: number;
  successRate: number;
}

const H = 240;
const PAD = { top: 16, right: 12, bottom: 26, left: 40 };
const FAIL_H = 44;

/**
 * 30-day success trend, hand-built in SVG: success-rate line on top, failed-job bars in a strip below,
 * a crosshair readout that works with pointer and arrow keys, and a visually hidden data table.
 */
export function TrendChart({ data }: { data: TrendDatum[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    const innerW = Math.max(100, width - PAD.left - PAD.right);
    const lineH = H - PAD.top - PAD.bottom - FAIL_H - 14;
    const minRate = Math.min(...data.map((d) => d.successRate));
    const floor = Math.max(0, Math.floor((minRate - 0.02) * 50) / 50);
    const step = innerW / Math.max(1, data.length - 1);
    const x = (i: number) => PAD.left + i * step;
    const y = (r: number) => PAD.top + (1 - (r - floor) / (1 - floor)) * lineH;
    const maxFail = Math.max(1, ...data.map((d) => d.failed));
    const failTop = PAD.top + lineH + 14;
    const barW = Math.max(2, Math.min(14, step * 0.55));
    const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.successRate).toFixed(1)}`).join("");
    const area = `${line}L${x(data.length - 1).toFixed(1)},${PAD.top + lineH}L${PAD.left},${PAD.top + lineH}Z`;
    const ticks = [floor, floor + (1 - floor) / 2, 1];
    let minIdx = 0;
    data.forEach((d, i) => {
      if (d.successRate < data[minIdx]!.successRate) minIdx = i;
    });
    return { innerW, lineH, floor, step, x, y, maxFail, failTop, barW, line, area, ticks, minIdx };
  }, [data, width]);

  const active = hover ?? null;
  const d = active !== null ? data[active] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.round((e.clientX - rect.left - PAD.left) / geo.step);
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? data.length - 2) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  const low = data[geo.minIdx]!;
  const summary = `Daily backup success rate over 30 days. Lowest ${formatPercent(low.successRate)} on ${formatDay(low.date)}; latest ${formatPercent(data[data.length - 1]!.successRate)}.`;

  return (
    <div className={styles.wrap} ref={ref}>
      <svg
        width={width}
        height={H}
        className={styles.svg}
        role="img"
        aria-label={summary}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={geo.y(t)} y2={geo.y(t)} className={styles.grid} />
            <text x={PAD.left - 8} y={geo.y(t) + 4} className={styles.axis} textAnchor="end">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        <path d={geo.area} className={styles.area} />
        <path d={geo.line} className={styles.line} pathLength={1} />

        {/* Lowest day callout */}
        <g className={styles.callout}>
          <line x1={geo.x(geo.minIdx)} x2={geo.x(geo.minIdx)} y1={geo.y(low.successRate) + 6} y2={geo.failTop - 4} className={styles.calloutLine} />
          <circle cx={geo.x(geo.minIdx)} cy={geo.y(low.successRate)} r={3.5} className={styles.lowDot} />
        </g>

        {/* Failed jobs strip */}
        <text x={PAD.left - 8} y={geo.failTop + 10} className={styles.axis} textAnchor="end">
          fail
        </text>
        <line x1={PAD.left} x2={width - PAD.right} y1={geo.failTop + FAIL_H} y2={geo.failTop + FAIL_H} className={styles.grid} />
        {data.map((p, i) => {
          const h = (p.failed / geo.maxFail) * FAIL_H;
          return (
            <rect
              key={p.date}
              x={geo.x(i) - geo.barW / 2}
              y={geo.failTop + FAIL_H - h}
              width={geo.barW}
              height={Math.max(1, h)}
              rx={1.5}
              className={i === active ? styles.failActive : styles.fail}
            />
          );
        })}

        {data.map((p, i) =>
          i % 5 === 4 || i === 0 ? (
            <text key={p.date} x={geo.x(i)} y={H - 6} className={styles.axis} textAnchor="middle">
              {formatDay(p.date)}
            </text>
          ) : null,
        )}

        {d && active !== null ? (
          <g>
            <line x1={geo.x(active)} x2={geo.x(active)} y1={PAD.top} y2={geo.failTop + FAIL_H} className={styles.cross} />
            <circle cx={geo.x(active)} cy={geo.y(d.successRate)} r={4} className={styles.dot} />
          </g>
        ) : null}
      </svg>

      <div className={styles.readout} aria-live="polite">
        {d ? (
          <>
            <span className="mono">{formatDay(d.date)}</span>
            <span>
              <strong className="mono">{formatPercent(d.successRate)}</strong> success
            </span>
            <span className="mono muted">{formatInt(d.succeeded)} ok</span>
            <span className="mono muted">{formatInt(d.warning)} warn</span>
            <span className={`mono ${styles.failText}`}>{formatInt(d.failed)} failed</span>
          </>
        ) : (
          <>
            <span className="muted">Lowest day</span>
            <span className="mono">{formatDay(low.date)}</span>
            <span>
              <strong className="mono">{formatPercent(low.successRate)}</strong> success
            </span>
            <span className={`mono ${styles.failText}`}>{formatInt(low.failed)} failed</span>
            <span className="faint">Hover or use arrow keys to inspect a day</span>
          </>
        )}
      </div>

      <table className="sr-only">
        <caption>Backup outcomes per day</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Success rate</th>
            <th>Succeeded</th>
            <th>Warning</th>
            <th>Failed</th>
          </tr>
        </thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.date}>
              <td>{formatDay(p.date)}</td>
              <td>{formatPercent(p.successRate)}</td>
              <td>{p.succeeded}</td>
              <td>{p.warning}</td>
              <td>{p.failed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
