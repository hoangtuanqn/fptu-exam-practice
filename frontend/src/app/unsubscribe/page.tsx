import { pageMetadata } from "@/shared/seo/metadata";
import { UnsubscribePage } from "@/app/authPages";

export const metadata = pageMetadata("/unsubscribe");

export default function Page() {
  return <UnsubscribePage />;
}
