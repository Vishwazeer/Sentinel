"use client";

import { ErrorState } from "@/components/ui/State";

/** Route-level error boundary: keeps the shell alive and offers a retry of the failed segment. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState title="This view stopped working" message={error.digest ? `Reference ${error.digest}` : error.message} onRetry={reset} />;
}
