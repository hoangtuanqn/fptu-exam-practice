import { pageMetadata } from "@/shared/seo/metadata";
import { OnlinePage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/online");

export default function Page() {
  return <OnlinePage />;
}
