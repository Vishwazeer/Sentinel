import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsView } from "@/components/jobs/JobsView";

export const metadata: Metadata = { title: "Backup jobs" };

export default function JobsPage() {
  return (
    <Suspense fallback={null}>
      <JobsView />
    </Suspense>
  );
}
