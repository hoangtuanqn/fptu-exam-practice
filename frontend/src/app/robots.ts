import type { MetadataRoute } from "next";
import { brand } from "../../brand.config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/exam/", "/deposit/", "/auth/", "/reset-password", "/verify-email", "/dev/"] },
    sitemap: brand.siteUrl ? `${brand.siteUrl}/sitemap.xml` : undefined,
  };
}
