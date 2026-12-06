import { pageMetadata } from "@/shared/seo/metadata";
import { ExamUploadPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/exam-upload");

export default function Page() {
  return <ExamUploadPage />;
}
