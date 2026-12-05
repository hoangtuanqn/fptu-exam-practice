import { pageMetadata } from "@/shared/seo/metadata";
import { ReferralsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/referrals");

export default function Page() {
  return <ReferralsPage />;
}
