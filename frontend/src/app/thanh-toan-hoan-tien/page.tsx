import type { Metadata } from "next";
import LegalPage from "@/features/legal/LegalPage";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/thanh-toan-hoan-tien");

export default function Page() {
  return <LegalPage slug="thanh-toan-hoan-tien" />;
}
