import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { ExamTrialPage } from "@/app/privatePages";

export async function generateMetadata({ params }: { params: Promise<{ examId: string }> }): Promise<Metadata> {
  const { examId } = await params;
  return pageMetadata(`/exam/${examId}/trial`);
}

export default function Page() {
  return <ExamTrialPage />;
}
