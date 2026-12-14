import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WedSelect — Wedding Photo Selection",
    short_name: "WedSelect",
    description: "Your Wedding. Your Moments. Your Selection.",
    start_url: "/gallery/login",
    display: "standalone",
    background_color: "#0a0a0c",
    theme_color: "#ea580c",
  };
}
