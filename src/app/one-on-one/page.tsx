import type { Metadata } from "next";
import { SectionShell } from "@/components/layout/section-shell";

export const metadata: Metadata = { title: "1V1" };

export default function OneOnOnePage() {
  return <SectionShell areaId="one-on-one" />;
}

