"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon, type IconName } from "./Icon";
import { Kbd } from "./Chip";
import styles from "./CommandPalette.module.css";

export interface PaletteItem {
  id: string;
  label: string;
  group: string;
  icon?: IconName;
  hint?: string;
  onSelect: () => void;
}

/**
 * Generic Cmd/Ctrl+K palette. The caller supplies items for the current query, so the palette stays
 * dumb and reusable (navigation, actions, entity search and Ask Sentinel all plug in from outside).
 */
export function CommandPalette({
  open,
  onOpenChange,
  getItems,
  placeholder = "Type a command or search",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  getItems: (query: string) => PaletteItem[];
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const items = useMemo(() => getItems(query.trim()), [getItems, query]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const run = (item: PaletteItem | undefined) => {
    if (!item) return;
    onOpenChange(false);
    // Let the dialog close (and restore focus) before the action moves focus elsewhere.
    requestAnimationFrame(() => item.onSelect());
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(items[active]);
    }
  };

  let lastGroup = "";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.content} aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <div className={styles.inputRow}>
            <Icon name="search" size={16} />
            <input
              className={styles.input}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKey}
              placeholder={placeholder}
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
              aria-label="Command"
              autoFocus
            />
            <Kbd>Esc</Kbd>
          </div>
          <div className={styles.list} role="listbox" id={listId} ref={listRef} aria-label="Results">
            {items.length === 0 ? <p className={styles.empty}>No commands match “{query}”.</p> : null}
            {items.map((item, i) => {
              const header = item.group !== lastGroup ? item.group : null;
              lastGroup = item.group;
              return (
                <div key={item.id}>
                  {header ? (
                    <div className={styles.group} role="presentation">
                      {header}
                    </div>
                  ) : null}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    data-index={i}
                    className={styles.item}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(item)}
                  >
                    <Icon name={item.icon ?? "chevronRight"} size={15} />
                    <span className={styles.label}>{item.label}</span>
                    {item.hint ? <span className={styles.hint}>{item.hint}</span> : null}
                  </div>
                </div>
              );
            })}
          </div>
          <div className={styles.footer}>
            <span>
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> to move
            </span>
            <span>
              <Kbd>Enter</Kbd> to run
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
