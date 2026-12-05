import type { Metadata } from "next";
import FeaturesPage from "@/features/landing/FeaturesPage";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/features");

export default function Page() {
  return <FeaturesPage />;
}
