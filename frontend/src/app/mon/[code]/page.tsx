import type { Metadata } from "next";
import { connection } from "next/server";
import type { CatalogPage } from "@/features/exam-store/catalog.api";
import SubjectPage from "@/features/landing/SubjectPage";
import type { LessonOutline } from "@/features/lesson/lesson.api";
import type { SubjectInfo } from "@/features/subject/subject.api";
import { serverGet, subjectCodeOr404 } from "@/shared/api/server";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";
import { SUBJECTS, subjectPath, subjectSeo } from "../../../../seo.config";

type Props = { params: Promise<{ code: string }> };

// Tên môn đọc từ API (môn mới có trang ngay, không cần build lại); seo.subjects.json chỉ để dự phòng. Môn không có thì API trả 404.
async function load(params: Props["params"]) {
  const code = subjectCodeOr404((await params).code);
  await connection();
  const info = await serverGet<SubjectInfo>(`/subjects/${code}`);
  return { ...info, name: info.name || (SUBJECTS.find((s) => s.code === code)?.name ?? code) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const info = await load(params);
  return pageMetadata(subjectPath(info.code), subjectSeo(info));
}

export default async function Page({ params }: Props) {
  const info = await load(params);
  const [lessons, exams] = await Promise.all([serverGet<LessonOutline>(`/lessons/subjects/${info.code}`), serverGet<CatalogPage>(`/catalog/exams?subject=${info.code}&page=1`)]);
  return (
    <>
      <Breadcrumbs items={[["Trang chủ", "/"], ["Kho đề", "/kho-de"], [info.code, subjectPath(info.code)]]} />
      <SubjectPage info={info} lessons={lessons} exams={exams} />
    </>
  );
}
