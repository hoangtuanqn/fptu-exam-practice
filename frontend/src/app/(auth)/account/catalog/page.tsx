import { pageMetadata } from "@/shared/seo/metadata";
import { CatalogRedirect } from "./CatalogRedirect";

export const metadata = pageMetadata("/account/catalog");

export default function Page() {
  return <CatalogRedirect />;
}
