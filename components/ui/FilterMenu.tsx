"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";
import styles from "./FilterMenu.module.css";

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Multi-select popover (checkbox list). Closes on Escape or outside click and returns focus to its trigger. */
export function FilterMenu<T extends string>({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: FilterOption<T>[];
  selected: T[];
  onChange: (next: T[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) root.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [open]);

  const toggle = (v: T) => onChange(selected.includes(v) ? selected.filter((s) => s !== v) : [...selected, v]);
  const active = selected.length > 0;

  return (
    <div className={styles.root} ref={root}>
      <button
        ref={trigger}
        type="button"
        className={`${styles.trigger} ${active ? styles.active : ""}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        {active ? <span className={`${styles.count} mono`}>{selected.length}</span> : null}
        <Icon name="chevronDown" size={14} />
      </button>
      {open ? (
        <div className={styles.menu} id={menuId} role="group" aria-label={`${label} filter`}>
          {options.map((o) => (
            <label key={o.value} className={styles.option}>
              <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
              <span className={styles.box} aria-hidden="true">
                <Icon name="check" size={12} />
              </span>
              <span className={styles.optionLabel}>{o.label}</span>
              {o.count !== undefined ? <span className={`${styles.optionCount} mono`}>{o.count.toLocaleString("en-US")}</span> : null}
            </label>
          ))}
          {active ? (
            <button type="button" className={styles.clear} onClick={() => onChange([])}>
              Clear {label.toLowerCase()}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
