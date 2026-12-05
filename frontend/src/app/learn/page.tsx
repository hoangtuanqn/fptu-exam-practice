import type { Metadata } from "next";
import { connection } from "next/server";
import type { LessonSubjects } from "@/features/lesson/lesson.api";
import LessonHomePage from "@/features/lesson/LessonHomePage";
import { serverGet } from "@/shared/api/server";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/learn");

export default async function Page() {
  await connection();
  return <LessonHomePage initial={await serverGet<LessonSubjects>("/lessons/subjects")} />;
}
