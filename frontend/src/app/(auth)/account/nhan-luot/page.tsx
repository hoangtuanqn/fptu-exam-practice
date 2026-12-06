import { pageMetadata } from "@/shared/seo/metadata";
import { ClaimTurnPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/nhan-luot");

export default function Page() {
  return <ClaimTurnPage />;
}
