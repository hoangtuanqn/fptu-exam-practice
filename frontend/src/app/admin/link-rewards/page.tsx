import { pageMetadata } from "@/shared/seo/metadata";
import { LinkRewardSettingsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/link-rewards");

export default function Page() {
  return <LinkRewardSettingsPage />;
}
