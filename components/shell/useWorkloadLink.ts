"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";

/** The workload drawer is URL state (`?workload=wl-0042`) so it is deep-linkable and survives refresh. */
export function useWorkloadLink() {
  const router = useRouter();
  const pathname = usePathname();
  const open = useCallback(
    (id: string) => {
      const p = new URLSearchParams(window.location.search);
      p.set("workload", id);
      router.push(`${pathname}?${p.toString()}`, { scroll: false });
    },
    [router, pathname],
  );
  const close = useCallback(() => {
    const p = new URLSearchParams(window.location.search);
    p.delete("workload");
    const s = p.toString();
    router.push(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [router, pathname]);
  return { open, close };
}
