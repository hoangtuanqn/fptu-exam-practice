import { pageMetadata } from "@/shared/seo/metadata";
import { AdminContributionsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/contributions");

export default function Page() {
  return <AdminContributionsPage />;
}
