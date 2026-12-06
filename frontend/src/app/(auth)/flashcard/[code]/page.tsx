import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { FlashcardSubjectPage } from "@/app/privatePages";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  return pageMetadata(`/flashcard/${code}`);
}

export default function Page() {
  return <FlashcardSubjectPage />;
}
