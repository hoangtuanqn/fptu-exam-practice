import { pageMetadata } from "@/shared/seo/metadata";
import { ProfilePage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/profile");

export default function Page() {
  return <ProfilePage />;
}
