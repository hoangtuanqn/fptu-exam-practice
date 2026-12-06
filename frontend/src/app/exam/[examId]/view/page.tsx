import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { OldViewRedirect } from "./OldViewRedirect";

export async function generateMetadata({ params }: { params: Promise<{ examId: string }> }): Promise<Metadata> {
  const { examId } = await params;
  return pageMetadata(`/exam/${examId}/view`);
}

export default function Page() {
  return <OldViewRedirect />;
}
