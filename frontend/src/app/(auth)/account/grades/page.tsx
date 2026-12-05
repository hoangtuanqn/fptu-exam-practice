import { pageMetadata } from "@/shared/seo/metadata";
import { GradesPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/grades");

export default function Page() {
  return <GradesPage />;
}
