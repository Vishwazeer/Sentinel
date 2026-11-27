import type { Metadata } from "next";
import { AnomaliesView } from "@/components/anomalies/AnomaliesView";

export const metadata: Metadata = { title: "Anomalies" };

export default function AnomaliesPage() {
  return <AnomaliesView />;
}
