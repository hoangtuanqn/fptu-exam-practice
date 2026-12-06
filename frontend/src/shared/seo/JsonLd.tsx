import { brand } from "../../../brand.config";

// Dữ liệu có cấu trúc. "<" được mã hoá để chuỗi từ API không đóng được thẻ script.
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** [tên, đường dẫn] từ trang chủ tới trang hiện tại. Thiếu địa chỉ website thì bỏ (Google cần địa chỉ tuyệt đối). */
export function Breadcrumbs({ items }: { items: [string, string][] }) {
  if (!brand.siteUrl) return null;
  const itemListElement = items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${brand.siteUrl}${path === "/" ? "" : path}/` }));
  return <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement }} />;
}

export function SiteJsonLd() {
  if (!brand.siteUrl) return null;
  const url = `${brand.siteUrl}/`;
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Organization", name: brand.company, url, logo: `${brand.siteUrl}/icon-512.png`, ...(brand.facebookUrl && { sameAs: [brand.facebookUrl] }), ...(brand.contactEmail && { email: brand.contactEmail }) },
          { "@type": "WebSite", name: brand.siteName, alternateName: brand.product, url, inLanguage: "vi" },
        ],
      }}
    />
  );
}
