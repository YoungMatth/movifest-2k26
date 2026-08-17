import type { Metadata } from "next";
import { SectionShell } from "@/components/layout/section-shell";

export const metadata: Metadata = { title: "Sponsors" };

export default function SponsorsPage() {
  return <SectionShell areaId="sponsors" />;
}
