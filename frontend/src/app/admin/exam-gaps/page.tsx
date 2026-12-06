import { pageMetadata } from "@/shared/seo/metadata";
import { ExamGapsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/exam-gaps");

export default function Page() {
  return <ExamGapsPage />;
}
