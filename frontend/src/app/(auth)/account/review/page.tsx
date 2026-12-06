import { pageMetadata } from "@/shared/seo/metadata";
import { ReviewPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/review");

export default function Page() {
  return <ReviewPage />;
}
