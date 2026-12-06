import { pageMetadata } from "@/shared/seo/metadata";
import { ExamStorePage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/exams");

export default function Page() {
  return <ExamStorePage />;
}
