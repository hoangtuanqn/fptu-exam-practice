import { pageMetadata } from "@/shared/seo/metadata";
import { AttemptsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/attempts");

export default function Page() {
  return <AttemptsPage />;
}
