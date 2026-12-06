import { pageMetadata } from "@/shared/seo/metadata";
import { BadgesPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/badges");

export default function Page() {
  return <BadgesPage />;
}
