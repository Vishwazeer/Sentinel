"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { SUGGESTED_PROMPTS } from "@/lib/ask/answer";
import { KIND_LABEL, REGION_META, STATUS_LABEL, TIER_LABEL } from "@/lib/data/constants";
import type { JobFilter } from "@/lib/jobs/schema";
import { Button } from "@/components/ui/Button";
import { Chip, Kbd } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAsk } from "./AskContext";
import styles from "./AskSentinel.module.css";

interface ChipSpec {
  field: keyof JobFilter;
  value?: string;
  label: string;
  text: string;
}

export function filterChips(f: JobFilter): ChipSpec[] {
  const out: ChipSpec[] = [];
  f.status?.forEach((s) => out.push({ field: "status", value: s, label: "Status", text: STATUS_LABEL[s] }));
  f.region?.forEach((r) => out.push({ field: "region", value: r, label: "Region", text: REGION_META[r].name }));
  f.kind?.forEach((k) => out.push({ field: "kind", value: k, label: "Type", text: KIND_LABEL[k] }));
  f.tier?.forEach((t) => out.push({ field: "tier", value: t, label: "SLA", text: TIER_LABEL[t] }));
  if (f.sinceDays) out.push({ field: "sinceDays", label: "Since", text: f.sinceDays === 1 ? "24 hours" : `${f.sinceDays} days` });
  if (f.search) out.push({ field: "search", label: "Search", text: f.search });
  return out;
}

const SOURCE_LABEL = { rules: "Built-in parser", groq: "Groq model", gemini: "Gemini model" } as const;

export function AskSentinel() {
  const ask = useAsk();
  const { open, setOpen, query, setQuery, status, response, streamed, error, submit, removeFromFilter, undo, canUndo, inputRef } = ask;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, setOpen]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const showSuggestions = status === "idle" || status === "not-understood";

  return (
    <div className={styles.root} ref={root}>
      <form className={`${styles.bar} ${open ? styles.barOpen : ""}`} onSubmit={onSubmit} role="search" aria-label="Ask Sentinel">
        <span className={styles.mark}>
          <LogoMark size={16} />
        </span>
        <label htmlFor="ask-input" className="sr-only">
          Ask Sentinel about your backup jobs
        </label>
        <input
          id="ask-input"
          ref={inputRef}
          className={styles.input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder="Ask Sentinel: failed backups in Mumbai last 7 days"
          autoComplete="off"
          spellCheck={false}
          aria-describedby="ask-hint"
        />
        <span className={styles.hint} id="ask-hint">
          <Kbd>/</Kbd>
        </span>
      </form>

      {open ? (
        <div className={styles.panel} id="ask-panel" role="region" aria-label="Ask Sentinel answer">
          {status === "thinking" ? (
            <div className={styles.section} role="status" aria-live="polite">
              <p className={styles.meta}>Reading your question</p>
              <div className={styles.lines}>
                <Skeleton width="82%" height={12} />
                <Skeleton width="54%" height={12} />
              </div>
            </div>
          ) : null}

          {(status === "streaming" || status === "done") && response ? (
            <div className={styles.section}>
              <p className={styles.meta}>
                <span className={styles.source}>{SOURCE_LABEL[response.source]}</span>
                <span>Filter applied to Backup jobs</span>
              </p>
              <p className={styles.answer} aria-live="polite">
                {streamed}
                {status === "streaming" ? <span className={styles.caret} aria-hidden="true" /> : null}
              </p>
              {status === "done" ? (
                <>
                  {response.notes.map((n) => (
                    <p key={n} className={styles.note}>
                      <Icon name="info" size={13} /> {n}
                    </p>
                  ))}
                  <div className={styles.chips} aria-label="Applied filters">
                    {filterChips(response.filter).map((c) => (
                      <Chip key={`${c.field}-${c.value ?? ""}`} label={c.label} value={c.text} tone="accent" onRemove={() => removeFromFilter(c.field, c.value)} />
                    ))}
                  </div>
                  <div className={styles.actions}>
                    <Button size="sm" variant="ghost" icon="undo" onClick={undo} disabled={!canUndo}>
                      Undo
                    </Button>
                    <details className={styles.details}>
                      <summary>
                        <Icon name="code" size={13} /> View generated GraphQL
                      </summary>
                      <pre className={styles.code}>
                        <code>{response.graphql}</code>
                      </pre>
                    </details>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}

          {status === "not-understood" ? (
            <div className={`${styles.section} ${styles.notUnderstood}`} role="status">
              <p className={styles.answer}>
                Sentinel could not turn “{response?.query}” into a job filter.
              </p>
              <p className={styles.note}>Name a status (failed, running), a region (Mumbai, Frankfurt), a workload type (databases, SaaS apps) or a time range (last 7 days).</p>
            </div>
          ) : null}

          {status === "error" ? (
            <div className={`${styles.section} ${styles.notUnderstood}`} role="alert">
              <p className={styles.answer}>The question did not reach Sentinel.</p>
              <p className={`${styles.note} mono`}>{error}</p>
              <div className={styles.actions}>
                <Button size="sm" icon="refresh" onClick={() => void submit()}>
                  Try again
                </Button>
              </div>
            </div>
          ) : null}

          {showSuggestions ? (
            <div className={styles.section}>
              <p className={styles.meta}>{status === "not-understood" ? "Questions Sentinel understands" : "Try a question"}</p>
              <ul className={styles.suggestions}>
                {SUGGESTED_PROMPTS.map((p) => (
                  <li key={p}>
                    <button type="button" className={styles.suggestion} onClick={() => void submit(p)}>
                      <Icon name="prompt" size={13} />
                      {p}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
