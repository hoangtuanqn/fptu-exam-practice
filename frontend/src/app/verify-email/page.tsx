import { pageMetadata } from "@/shared/seo/metadata";
import { VerifyEmailPage } from "@/app/authPages";

export const metadata = pageMetadata("/verify-email");

export default function Page() {
  return <VerifyEmailPage />;
}
