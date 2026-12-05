import type { Metadata } from "next";
import { connection } from "next/server";
import type { CatalogPage, CatalogSubject, LibraryOverview } from "@/features/exam-store/catalog.api";
import PublicCatalogPage from "@/features/exam-store/PublicCatalogPage";
import { serverGet } from "@/shared/api/server";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/kho-de");

export default async function Page({ searchParams }: { searchParams: Promise<{ subject?: string | string[] }> }) {
  await connection(); // dựng lúc có người xem: next build không cần API
  const { subject } = await searchParams;
  const code = typeof subject === "string" && /^[A-Za-z]{2,6}\d{3}[A-Za-z]?$/.test(subject) ? subject.toUpperCase() : "";
  const [subjects, overview, exams] = await Promise.all([
    serverGet<CatalogSubject[]>("/catalog/subjects"),
    serverGet<LibraryOverview>("/catalog/overview"),
    code ? serverGet<CatalogPage>(`/catalog/exams?subject=${code}&page=1`) : undefined,
  ]);
  return <PublicCatalogPage initial={{ subjects, overview, exams }} />;
}
