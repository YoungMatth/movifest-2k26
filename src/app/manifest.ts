import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MOVIFEST 2K26 — 3v3 OPEN",
    short_name: "MOVIFEST 2K26",
    description: "Live scores, schedule and standings from the court.",
    start_url: "/",
    display: "standalone",
    background_color: "#101010",
    theme_color: "#FF6500",
  };
}
