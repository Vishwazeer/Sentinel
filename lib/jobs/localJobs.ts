import type { Job } from "@/lib/data/dataset";

/**
 * Jobs created in this browser session via `runBackupNow`. The 100k seeded jobs are generated
 * client-side; this tiny external store lets the table show on-demand runs without refetching.
 */
let jobs: Job[] = [];
const listeners = new Set<() => void>();

export const localJobs = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  getSnapshot: () => jobs,
  getServerSnapshot: () => jobs,
  add(job: Job) {
    jobs = [job, ...jobs.filter((j) => j.id !== job.id)];
    listeners.forEach((l) => l());
  },
};
