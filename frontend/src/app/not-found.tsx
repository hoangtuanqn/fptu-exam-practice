import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import NotFoundPage from "./NotFoundPage";

// Next tự thêm robots noindex cho trang 404; đặt thêm ở đây sẽ ra hai thẻ robots
export const metadata: Metadata = { ...pageMetadata("/404"), robots: undefined };

export default function NotFound() {
  return <NotFoundPage />;
}
