import { pageMetadata } from "@/shared/seo/metadata";
import { ReferralPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/referral");

export default function Page() {
  return <ReferralPage />;
}
