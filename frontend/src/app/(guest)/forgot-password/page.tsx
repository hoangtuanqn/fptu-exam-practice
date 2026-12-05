import { pageMetadata } from "@/shared/seo/metadata";
import { ForgotPasswordPage } from "@/app/authPages";

export const metadata = pageMetadata("/forgot-password");

export default function Page() {
  return <ForgotPasswordPage />;
}
