"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AskResponse } from "@/lib/ask/answer";
import { describeFilter } from "@/lib/ask/describe";
import { buildGraphQL } from "@/lib/ask/graphql";
import { DEFAULT_SORT, normalizeFilter, type JobFilter } from "@/lib/jobs/schema";
import { toSearchString } from "@/lib/jobs/url";

export type AskStatus = "idle" | "thinking" | "streaming" | "done" | "not-understood" | "error";

interface AskApi {
  open: boolean;
  setOpen: (open: boolean) => void;
  query: string;
  setQuery: (q: string) => void;
  status: AskStatus;
  response: AskResponse | null;
  /** The explanation as revealed so far (typewriter). */
  streamed: string;
  error: string | null;
  submit: (q?: string) => Promise<void>;
  removeFromFilter: (field: keyof JobFilter, value?: string) => void;
  undo: () => void;
  canUndo: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

const AskContext = createContext<AskApi | null>(null);

function currentLocation() {
  return window.location.pathname + window.location.search;
}

export function AskProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<AskStatus>("idle");
  const [response, setResponse] = useState<AskResponse | null>(null);
  const [streamed, setStreamed] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const requestId = useRef(0);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const stream = useCallback((text: string, onDone: () => void) => {
    if (timer.current) clearInterval(timer.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStreamed(text);
      onDone();
      return;
    }
    let i = 0;
    setStreamed("");
    timer.current = setInterval(() => {
      i += 2;
      setStreamed(text.slice(0, i));
      if (i >= text.length) {
        clearInterval(timer.current!);
        timer.current = null;
        onDone();
      }
    }, 16);
  }, []);

  const applyFilter = useCallback(
    (filter: JobFilter) => {
      const search = toSearchString(filter, DEFAULT_SORT);
      const target = search ? `/jobs?${search}` : "/jobs";
      const from = currentLocation();
      if (from !== target) setHistory((h) => [...h.slice(-19), from]);
      router.push(target, { scroll: false });
    },
    [router],
  );

  const undo = useCallback(() => {
    const prev = history[history.length - 1];
    if (prev === undefined) return;
    setHistory((h) => h.slice(0, -1));
    router.push(prev, { scroll: false });
  }, [history, router]);

  const submit = useCallback(
    async (q?: string) => {
      const text = (q ?? query).trim();
      if (!text) return;
      if (q !== undefined) setQuery(q);
      setOpen(true);
      setStatus("thinking");
      setError(null);
      setStreamed("");
      const id = ++requestId.current;
      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query: text }),
        });
        const data = (await res.json()) as AskResponse & { error?: string };
        if (id !== requestId.current) return;
        if (!res.ok) throw new Error(data.error ?? `Ask failed with status ${res.status}`);
        setResponse(data);
        if (!data.understood) {
          setStatus("not-understood");
          return;
        }
        setStatus("streaming");
        stream(data.explanation, () => {
          setStatus("done");
          applyFilter(data.filter);
        });
      } catch (err) {
        if (id !== requestId.current) return;
        setError((err as Error).message);
        setStatus("error");
      }
    },
    [query, stream, applyFilter],
  );

  const removeFromFilter = useCallback(
    (field: keyof JobFilter, value?: string) => {
      if (!response) return;
      const f: JobFilter = { ...response.filter };
      const current = f[field];
      if (Array.isArray(current) && value) {
        (f as Record<string, unknown>)[field] = (current as string[]).filter((v) => v !== value);
      } else {
        delete f[field];
      }
      const filter = normalizeFilter(f);
      const explanation = describeFilter(filter);
      setResponse({ ...response, filter, explanation, graphql: buildGraphQL(filter) });
      setStreamed(explanation);
      applyFilter(filter);
    },
    [response, applyFilter],
  );

  const api = useMemo<AskApi>(
    () => ({
      open,
      setOpen,
      query,
      setQuery,
      status,
      response,
      streamed,
      error,
      submit,
      removeFromFilter,
      undo,
      canUndo: history.length > 0,
      inputRef,
    }),
    [open, query, status, response, streamed, error, submit, removeFromFilter, undo, history.length],
  );

  return <AskContext.Provider value={api}>{children}</AskContext.Provider>;
}

export function useAsk(): AskApi {
  const ctx = useContext(AskContext);
  if (!ctx) throw new Error("useAsk must be used inside <AskProvider>");
  return ctx;
}
