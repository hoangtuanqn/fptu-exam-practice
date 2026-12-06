import { pageMetadata } from "@/shared/seo/metadata";
import { DashboardPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin");

export default function Page() {
  return <DashboardPage />;
}
