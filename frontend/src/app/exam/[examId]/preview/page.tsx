import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { ExamPreviewPage } from "@/app/privatePages";

export async function generateMetadata({ params }: { params: Promise<{ examId: string }> }): Promise<Metadata> {
  const { examId } = await params;
  return pageMetadata(`/exam/${examId}/preview`);
}

export default function Page() {
  return <ExamPreviewPage />;
}
