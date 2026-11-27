"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { type JobFilter, type JobSort } from "@/lib/jobs/schema";
import { filterFromParams, sortFromParams, toSearchString } from "@/lib/jobs/url";

/** Filters and sort live in the URL: shareable, back-button friendly, and the target of Ask Sentinel. */
export function useJobFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = params.toString();

  const filter = useMemo(() => filterFromParams(new URLSearchParams(key)), [key]);
  const sort = useMemo(() => sortFromParams(new URLSearchParams(key)), [key]);

  const commit = useCallback(
    (nextFilter: JobFilter, nextSort: JobSort, mode: "push" | "replace" = "push") => {
      const s = toSearchString(nextFilter, nextSort, new URLSearchParams(window.location.search));
      const url = s ? `${pathname}?${s}` : pathname;
      if (mode === "replace") router.replace(url, { scroll: false });
      else router.push(url, { scroll: false });
    },
    [router, pathname],
  );

  const setFilter = useCallback((f: JobFilter, mode?: "push" | "replace") => commit(f, sort, mode), [commit, sort]);
  const setSort = useCallback((s: JobSort) => commit(filter, s, "replace"), [commit, filter]);

  return { filter, sort, setFilter, setSort };
}
