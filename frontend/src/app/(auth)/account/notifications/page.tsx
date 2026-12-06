import { pageMetadata } from "@/shared/seo/metadata";
import { NotificationsPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/notifications");

export default function Page() {
  return <NotificationsPage />;
}
