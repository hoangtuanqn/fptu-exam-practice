import { pageMetadata } from "@/shared/seo/metadata";
import { MyReportsPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/reports");

export default function Page() {
  return <MyReportsPage />;
}
