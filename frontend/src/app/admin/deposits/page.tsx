import { pageMetadata } from "@/shared/seo/metadata";
import { DepositsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/deposits");

export default function Page() {
  return <DepositsPage />;
}
