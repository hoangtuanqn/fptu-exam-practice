import { pageMetadata } from "@/shared/seo/metadata";
import { AdminBadgesPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/badges");

export default function Page() {
  return <AdminBadgesPage />;
}
