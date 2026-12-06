import { pageMetadata } from "@/shared/seo/metadata";
import { MarketingPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/marketing");

export default function Page() {
  return <MarketingPage />;
}
