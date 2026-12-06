import { pageMetadata } from "@/shared/seo/metadata";
import { GiftCodesPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/gift-codes");

export default function Page() {
  return <GiftCodesPage />;
}
