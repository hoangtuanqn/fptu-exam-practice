import type { MetadataRoute } from "next";
import { brand } from "../../brand.config";

// /manifest.webmanifest để cài web như app (PWA), lấy tên và màu từ brand nên đổi env là đổi theo
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: brand.title,
    short_name: brand.product,
    description: brand.description,
    lang: "vi",
    categories: ["education"],
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: brand.themeColor,
    background_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
