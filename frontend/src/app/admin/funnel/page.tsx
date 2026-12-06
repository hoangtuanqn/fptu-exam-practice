import { pageMetadata } from "@/shared/seo/metadata";
import { FunnelPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/funnel");

export default function Page() {
  return <FunnelPage />;
}
