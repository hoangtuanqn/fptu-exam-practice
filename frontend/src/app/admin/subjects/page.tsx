import { pageMetadata } from "@/shared/seo/metadata";
import { SubjectsManagerPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/subjects");

export default function Page() {
  return <SubjectsManagerPage />;
}
