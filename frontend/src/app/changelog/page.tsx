import type { Metadata } from "next";
import ChangelogPage from "@/features/changelog/ChangelogPage";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/changelog");

export default function Page() {
  return <ChangelogPage />;
}
