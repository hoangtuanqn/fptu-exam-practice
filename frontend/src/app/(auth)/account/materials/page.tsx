import { pageMetadata } from "@/shared/seo/metadata";
import { MaterialsPage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/materials");

export default function Page() {
  return <MaterialsPage />;
}
