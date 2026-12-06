import type { Metadata } from "next";
import { brand } from "../../../brand.config";
import { fullTitle, NOT_FOUND_SEO, seoFor } from "../../../seo.config";

// Đổi ?v= khi thay ảnh để Facebook/Zalo nạp lại ảnh mới thay vì ảnh đã cache
export const ogImage = { url: `${brand.siteUrl}/og-cover.jpg?v=5`, width: 1200, height: 630, alt: `${brand.product}: đề thi FE FPTU có đáp án AI, giải thích từng câu, chấm điểm thang 10` };
// Trang khai báo openGraph thì Next thay cả object của layout, nên phần chung phải lặp lại ở mỗi trang
export const ogBase = { type: "website", locale: "vi_VN", siteName: brand.siteName, images: [ogImage] } as const;

/** Tiêu đề, mô tả, canonical, OG, Twitter và robots của một trang (seo.config.ts). Truyền đường dẫn thật, vd "/mon/pro192"; `seo` dùng khi dữ liệu trang lấy từ API; `page` > 1 là trang sau của một danh sách (canonical riêng). */
export function pageMetadata(pathname: string, seo = seoFor(pathname), page = 1): Metadata {
  const title = fullTitle(pathname, page > 1 ? { ...seo, title: `${seo.title} (trang ${page})` } : seo);
  const description = page > 1 ? `Trang ${page}. ${seo.description}` : seo.description;
  // Trang không tồn tại thì không có canonical
  const url = brand.siteUrl && seo !== NOT_FOUND_SEO ? `${brand.siteUrl}${pathname.replace(/\/+$/, "")}/${page > 1 ? `?page=${page}` : ""}` : undefined;
  return {
    title,
    description,
    alternates: { canonical: url ?? null },
    robots: { index: !!seo.index, follow: !!seo.index },
    openGraph: { ...ogBase, images: [ogImage], url, title, description },
    twitter: { card: "summary_large_image", title, description, images: [ogImage.url] },
  };
}
