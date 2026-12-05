import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ examId: string }> }): Promise<Metadata> {
  return pageMetadata(`/exam/${(await params).examId}`);
}

// Giao diện do layout của nhóm (practice) vẽ
export default function Page() {
  return null;
}
