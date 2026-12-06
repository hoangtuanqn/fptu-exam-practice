import type { Metadata } from "next";
import { connection } from "next/server";
import type { FlashcardSubject } from "@/features/flashcard/flashcard.api";
import FlashcardSubjectsPage from "@/features/flashcard/FlashcardSubjectsPage";
import { serverGet } from "@/shared/api/server";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/flashcard");

export default async function Page() {
  await connection();
  return <FlashcardSubjectsPage initial={await serverGet<{ items: FlashcardSubject[] }>("/flashcards/subjects")} />;
}
