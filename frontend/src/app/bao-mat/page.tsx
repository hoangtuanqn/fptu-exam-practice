import type { Metadata } from "next";
import LegalPage from "@/features/legal/LegalPage";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/bao-mat");

export default function Page() {
  return <LegalPage slug="bao-mat" />;
}
