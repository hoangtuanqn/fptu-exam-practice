import { pageMetadata } from "@/shared/seo/metadata";
import { AdminExamCommentsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/exam-comments");

export default function Page() {
  return <AdminExamCommentsPage />;
}
