import type { Metadata } from "next";
import LegalPage from "@/features/legal/LegalPage";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/dieu-khoan");

export default function Page() {
  return <LegalPage slug="dieu-khoan" />;
}
