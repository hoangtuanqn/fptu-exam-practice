import { pageMetadata } from "@/shared/seo/metadata";
import { ReportsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/reports");

export default function Page() {
  return <ReportsPage />;
}
