import { pageMetadata } from "@/shared/seo/metadata";
import { NoticesPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/notifications");

export default function Page() {
  return <NoticesPage />;
}
