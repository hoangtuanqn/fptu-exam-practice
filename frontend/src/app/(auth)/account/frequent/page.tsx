import { pageMetadata } from "@/shared/seo/metadata";
import { FrequentPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/frequent");

export default function Page() {
  return <FrequentPage />;
}
