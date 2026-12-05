import { pageMetadata } from "@/shared/seo/metadata";
import { ExamsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/exams");

export default function Page() {
  return <ExamsPage />;
}
