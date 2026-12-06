import { pageMetadata } from "@/shared/seo/metadata";
import { PurchasesPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/purchases");

export default function Page() {
  return <PurchasesPage />;
}
