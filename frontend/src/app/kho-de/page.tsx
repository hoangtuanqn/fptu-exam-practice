import type { Metadata } from "next";
import { connection } from "next/server";
import type { CatalogPage, CatalogSubject, LibraryOverview } from "@/features/exam-store/catalog.api";
import PublicCatalogPage from "@/features/exam-store/PublicCatalogPage";
import { FaqJsonLd } from "@/features/landing/FaqJsonLd";
import { FaqSection } from "@/features/landing/FaqSection";
import { featuredSubjects } from "@/features/exam-store/featuredSubjects";
import { SubjectIndex } from "@/features/exam-store/SubjectIndex";
import { loadExamPage, type ListQuery } from "@/features/exam-store/publicPage";
import { serverGet } from "@/shared/api/server";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";
import { subjectPath, subjectSeo } from "../../../seo.config";

type Props = { searchParams: Promise<ListQuery> };

async function load(searchParams: Props["searchParams"]) {
  await connection(); // dựng lúc có người xem: next build không cần API
  const query = await searchParams;
  const subjects = await serverGet<CatalogSubject[]>("/catalog/subjects");
  // Chỉ lấy đề cho mã có trong danh sách: mã bịa không tạo thêm cache hay tải cho backend (trang vẫn như cũ, trình duyệt tự hỏi)
  const subject = typeof query.subject === "string" ? subjects.find((s) => s.code === (query.subject as string).toUpperCase()) : undefined;
  const list = subject ? await loadExamPage(query, (page) => serverGet<CatalogPage>(`/catalog/exams?subject=${encodeURIComponent(subject.code)}&page=${page}`)) : null;
  return { subjects, subject, list };
}

// Danh sách đề của một môn trùng với trang /mon/<mã>: canonical trỏ về trang đó (đúng số trang)
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { subject, list } = await load(searchParams);
  if (!subject || !list) return pageMetadata("/kho-de");
  return pageMetadata(subjectPath(subject.code), subjectSeo({ code: subject.code, name: subject.name || subject.code }), list.page);
}

export default async function Page({ searchParams }: Props) {
  const [{ subjects, subject, list }, overview] = await Promise.all([load(searchParams), serverGet<LibraryOverview>("/catalog/overview")]);
  return (
    <>
      {/* Danh sách của một môn đã canonical về /mon/<mã> nên không mang breadcrumb của kho đề */}
      {!subject && <Breadcrumbs items={[["Trang chủ", "/"], ["Kho đề", "/kho-de"]]} />}
      <PublicCatalogPage initial={{ subjects, overview, exams: list?.exams }} index={
          <>
            <SubjectIndex subjects={subjects} />
            <FaqJsonLd />
            <FaqSection links={featuredSubjects(subjects, 6).map((code) => ({ code }))} />
          </>
        } />
    </>
  );
}
