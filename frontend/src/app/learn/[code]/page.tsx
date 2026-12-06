import type { Metadata } from "next";
import { connection } from "next/server";
import type { LessonOutline, LessonSubjects } from "@/features/lesson/lesson.api";
import LessonOutlinePage from "@/features/lesson/LessonOutlinePage";
import { findSubject, serverGet } from "@/shared/api/server";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";
import { learnSeo } from "../../../../seo.config";

type Props = { params: Promise<{ code: string }> };

// Mã không thuộc môn nào thì 404 trước khi gọi API theo mã
async function codeOf(params: Props["params"]) {
  const { code } = await params;
  await connection();
  return (await findSubject(code)).code;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = await codeOf(params);
  const path = `/learn/${code.toLowerCase()}`;
  // Chỉ môn đã có bài mới cho lên Google, tên môn lấy từ API
  const subject = (await serverGet<LessonSubjects>("/lessons/subjects")).subjects.find((s) => s.code.toUpperCase() === code);
  return subject ? pageMetadata(path, learnSeo(subject)) : { ...pageMetadata(path), robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const code = await codeOf(params);
  const outline = await serverGet<LessonOutline>(`/lessons/subjects/${code}`);
  return (
    <>
      <Breadcrumbs items={[["Trang chủ", "/"], ["Bí Kíp FE", "/learn"], [code, `/learn/${code.toLowerCase()}`]]} />
      <LessonOutlinePage initial={outline} />
    </>
  );
}
