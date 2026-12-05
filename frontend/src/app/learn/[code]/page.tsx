import type { Metadata } from "next";
import { connection } from "next/server";
import type { LessonOutline, LessonSubjects } from "@/features/lesson/lesson.api";
import LessonOutlinePage from "@/features/lesson/LessonOutlinePage";
import { serverGet, subjectCodeOr404 } from "@/shared/api/server";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";
import { learnSeo } from "../../../../seo.config";

type Props = { params: Promise<{ code: string }> };

const codeOf = async (params: Props["params"]) => subjectCodeOr404((await params).code);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = await codeOf(params);
  await connection();
  const path = `/learn/${code.toLowerCase()}`;
  // Chỉ môn đã có bài mới cho lên Google, tên môn lấy từ API
  const subject = (await serverGet<LessonSubjects>("/lessons/subjects")).subjects.find((s) => s.code.toUpperCase() === code);
  return subject ? pageMetadata(path, learnSeo(subject)) : { ...pageMetadata(path), robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const code = await codeOf(params);
  await connection();
  const outline = await serverGet<LessonOutline>(`/lessons/subjects/${code}`);
  return (
    <>
      <Breadcrumbs items={[["Trang chủ", "/"], ["Bí Kíp FE", "/learn"], [code, `/learn/${code.toLowerCase()}`]]} />
      <LessonOutlinePage initial={outline} />
    </>
  );
}
