import { pageMetadata } from "@/shared/seo/metadata";
import { CourseraPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/coursera");

export default function Page() {
  return <CourseraPage />;
}
