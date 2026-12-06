import { pageMetadata } from "@/shared/seo/metadata";
import { OverviewPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account");

export default function Page() {
  return <OverviewPage />;
}
