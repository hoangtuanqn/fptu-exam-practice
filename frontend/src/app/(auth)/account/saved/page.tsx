import { pageMetadata } from "@/shared/seo/metadata";
import { SavedPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/saved");

export default function Page() {
  return <SavedPage />;
}
