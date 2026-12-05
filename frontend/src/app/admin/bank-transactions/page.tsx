import { pageMetadata } from "@/shared/seo/metadata";
import { BankTransactionsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/bank-transactions");

export default function Page() {
  return <BankTransactionsPage />;
}
