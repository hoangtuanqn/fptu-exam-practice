import type { Metadata } from "next";
import FeaturesPage from "@/features/landing/FeaturesPage";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/features");

export default function Page() {
  return (
    <>
      <Breadcrumbs items={[["Trang chủ", "/"], ["Tính năng", "/features"]]} />
      <FeaturesPage />
    </>
  );
}
