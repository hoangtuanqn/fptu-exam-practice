import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import NotFoundPage from "./NotFoundPage";

export const metadata: Metadata = pageMetadata("/404");

export default function NotFound() {
  return <NotFoundPage />;
}
