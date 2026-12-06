import { pageMetadata } from "@/shared/seo/metadata";
import { AccountSettingsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/account-settings");

export default function Page() {
  return <AccountSettingsPage />;
}
