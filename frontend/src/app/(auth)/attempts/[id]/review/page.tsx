import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { AttemptReviewPage } from "@/app/privatePages";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return pageMetadata(`/attempts/${id}/review`);
}

export default function Page() {
  return <AttemptReviewPage />;
}
