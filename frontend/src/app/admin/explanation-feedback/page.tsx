import { pageMetadata } from "@/shared/seo/metadata";
import { FeedbackPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/explanation-feedback");

export default function Page() {
  return <FeedbackPage />;
}
