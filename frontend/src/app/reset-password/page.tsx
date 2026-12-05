import { pageMetadata } from "@/shared/seo/metadata";
import { ResetPasswordPage } from "@/app/authPages";

export const metadata = pageMetadata("/reset-password");

export default function Page() {
  return <ResetPasswordPage />;
}
