import type { Metadata } from "next";
import { SectionShell } from "@/components/layout/section-shell";

export const metadata: Metadata = { title: "Predictions" };

export default function PredictionsPage() {
  return <SectionShell areaId="predictions" />;
}

