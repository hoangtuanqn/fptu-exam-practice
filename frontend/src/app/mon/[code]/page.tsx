import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { CatalogPage } from "@/features/exam-store/catalog.api";
import { loadExamPage, type ListQuery } from "@/features/exam-store/publicPage";
import SubjectPage from "@/features/landing/SubjectPage";
import type { PlanInfo } from "@/features/plan/plan.api";
import type { LessonOutline, LessonSubjects } from "@/features/lesson/lesson.api";
import type { SubjectInfo } from "@/features/subject/subject.api";
import { findSubject, serverGet } from "@/shared/api/server";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";
import { subjectPath, subjectSeo } from "../../../../seo.config";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<ListQuery> };

// Tên môn đọc từ API (môn mới có trang ngay, không cần build lại); seo.subjects.json chỉ để dự phòng.
async function load(params: Props["params"]) {
  const { code: raw } = await params;
  await connection();
  return findSubject(raw);
}

// ?page không hợp lệ hoặc vượt số trang: 404 như mã môn bịa
async function loadList(code: string, searchParams: Props["searchParams"]) {
  const list = await loadExamPage(await searchParams, (page) => serverGet<CatalogPage>(`/catalog/exams?subject=${code}&page=${page}`));
  return list ?? notFound();
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const subject = await load(params);
  const { page } = await loadList(subject.code, searchParams);
  const metadata = pageMetadata(subjectPath(subject.code), subjectSeo(subject), page);
  // Môn chưa có đề lẫn bài học: trang vẫn mở nhưng không cho lên Google (sitemap cũng bỏ)
  const empty = !subject.exams && !(await serverGet<LessonSubjects>("/lessons/subjects")).subjects.some((s) => s.code.toUpperCase() === subject.code);
  return empty ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}

export default async function Page({ params, searchParams }: Props) {
  const subject = await load(params);
  const { code, name, hasRow } = subject;
  // Môn chưa có bản ghi thì không có API thông tin: dùng tên và số đề đã biết
  const info: SubjectInfo = hasRow ? { ...(await serverGet<SubjectInfo>(`/subjects/${code}`)), name } : { code, name, chapters: [], exams: subject.exams };
  // Giá chỉ là một dòng phụ: lỗi thì để trình duyệt tự lấy
  const [lessons, { exams }, plan] = await Promise.all([serverGet<LessonOutline>(`/lessons/subjects/${info.code}`), loadList(info.code, searchParams), serverGet<PlanInfo>("/plan").catch(() => undefined)]);
  return (
    <>
      <Breadcrumbs items={[["Trang chủ", "/"], ["Kho đề", "/kho-de"], [info.code, subjectPath(info.code)]]} />
      <SubjectPage info={info} hasRow={hasRow} lessons={lessons} exams={exams} initialPlan={plan} />
    </>
  );
}
