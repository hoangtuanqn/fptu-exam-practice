import { pageMetadata } from "@/shared/seo/metadata";
import { AdminCourseraPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/coursera");

export default function Page() {
  return <AdminCourseraPage />;
}
