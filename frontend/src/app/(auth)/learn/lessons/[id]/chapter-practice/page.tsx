import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { LessonPracticePage } from "@/app/privatePages";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return pageMetadata(`/learn/lessons/${id}/chapter-practice`);
}

export default function Page() {
  return <LessonPracticePage chapter />;
}
