import { pageMetadata } from "@/shared/seo/metadata";
import { SeasonPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/season");

export default function Page() {
  return <SeasonPage />;
}
