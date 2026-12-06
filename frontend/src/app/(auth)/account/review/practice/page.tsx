import { pageMetadata } from "@/shared/seo/metadata";
import { ReviewPracticePage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/review/practice");

export default function Page() {
  return <ReviewPracticePage />;
}
