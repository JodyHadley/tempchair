import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TempChair",
    short_name: "TempChair",
    description:
      "Dental temp staffing for the Treasure Valley. Dental Staffing, Simplified.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#006469",
    theme_color: "#006469",
    icons: [
      {
        src: "/brand/favicon_192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/favicon_512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon_512_maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
