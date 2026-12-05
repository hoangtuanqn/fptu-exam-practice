import { SiteJsonLd } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata = pageMetadata("/");

// Giao diện do layout của nhóm (practice) vẽ; trang chủ chỉ thêm dữ liệu có cấu trúc
export default function Page() {
  return <SiteJsonLd />;
}
