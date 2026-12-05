import { pageMetadata } from "@/shared/seo/metadata";
import { GiftCodePage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/giftcode");

export default function Page() {
  return <GiftCodePage />;
}
