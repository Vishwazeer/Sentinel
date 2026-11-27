import Link from "next/link";
import { EmptyState } from "@/components/ui/State";

export default function NotFound() {
  return (
    <EmptyState
      icon="search"
      title="No page at this address"
      action={
        <Link href="/" className="mono" style={{ color: "var(--accent)" }}>
          Back to the overview
        </Link>
      }
    >
      Sentinel has an overview, backup jobs, anomalies and settings.
    </EmptyState>
  );
}
