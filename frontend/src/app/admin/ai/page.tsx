import { pageMetadata } from "@/shared/seo/metadata";
import { AiPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/ai");

export default function Page() {
  return <AiPage />;
}
