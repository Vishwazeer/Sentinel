"use client";

import { useEffect, useRef, useState } from "react";

/** Counts from 0 to `target` once (first time a value arrives). Respects prefers-reduced-motion. */
export function useCountUp(target: number | undefined, duration = 900): number {
  const [value, setValue] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    if (target === undefined) return;
    if (done.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      done.current = true;
      return;
    }
    done.current = true;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setValue(target);
    };
  }, [target, duration]);

  return value;
}
