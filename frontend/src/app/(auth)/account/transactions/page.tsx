import { pageMetadata } from "@/shared/seo/metadata";
import { TransactionsPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/transactions");

export default function Page() {
  return <TransactionsPage />;
}
