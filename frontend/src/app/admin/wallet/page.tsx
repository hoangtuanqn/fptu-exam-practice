import { pageMetadata } from "@/shared/seo/metadata";
import { WalletHistoryPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/wallet");

export default function Page() {
  return <WalletHistoryPage />;
}
