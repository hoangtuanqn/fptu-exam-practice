import { pageMetadata } from "@/shared/seo/metadata";
import { ContributePage } from "@/app/privatePages";

export const metadata = pageMetadata("/account/contribute");

export default function Page() {
  return <ContributePage />;
}
