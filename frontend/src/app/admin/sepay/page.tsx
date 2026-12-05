import { pageMetadata } from "@/shared/seo/metadata";
import { SepayPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/sepay");

export default function Page() {
  return <SepayPage />;
}
