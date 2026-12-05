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
  const [subjects, overview] = await Promise.all([serverGet<CatalogSubject[]>("/catalog/subjects"), serverGet<LibraryOverview>("/catalog/overview")]);
  // Chỉ lấy đề cho mã có trong danh sách: mã bịa không tạo thêm cache hay tải cho backend (trang vẫn như cũ, trình duyệt tự hỏi)
  const code = typeof subject === "string" ? subjects.find((s) => s.code === subject.toUpperCase())?.code : undefined;
  const exams = code ? await serverGet<CatalogPage>(`/catalog/exams?subject=${encodeURIComponent(code)}&page=1`) : undefined;
  return <PublicCatalogPage initial={{ subjects, overview, exams }} />;
}
