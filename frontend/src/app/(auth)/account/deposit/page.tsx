import { pageMetadata } from "@/shared/seo/metadata";
import { DepositPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/deposit");

export default function Page() {
  return <DepositPage />;
}
