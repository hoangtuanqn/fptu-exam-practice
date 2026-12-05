import { pageMetadata } from "@/shared/seo/metadata";
import { QualityPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/quality");

export default function Page() {
  return <QualityPage />;
}
