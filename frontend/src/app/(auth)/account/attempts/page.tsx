import { pageMetadata } from "@/shared/seo/metadata";
import { AttemptsPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/attempts");

export default function Page() {
  return <AttemptsPage />;
}
