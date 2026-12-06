import { pageMetadata } from "@/shared/seo/metadata";
import { SystemNoticePage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/system-notices");

export default function Page() {
  return <SystemNoticePage />;
}
