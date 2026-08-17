import type { Metadata } from "next";
import { SectionShell } from "@/components/layout/section-shell";

export const metadata: Metadata = { title: "3PT Contest" };

export default function ThreePointPage() {
  return <SectionShell areaId="three-point" />;
}

