import { pageMetadata } from "@/shared/seo/metadata";
import { PromoSettingsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/promotions");

export default function Page() {
  return <PromoSettingsPage />;
}
