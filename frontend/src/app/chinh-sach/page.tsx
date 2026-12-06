import type { Metadata } from "next";
import LegalPage from "@/features/legal/LegalPage";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/chinh-sach");

export default function Page() {
  return <LegalPage />;
}
