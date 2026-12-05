import { pageMetadata } from "@/shared/seo/metadata";
import ForgotPasswordPage from "@/features/auth/pages/ForgotPasswordPage";

export const metadata = pageMetadata("/forgot-password");

export default function Page() {
  return <ForgotPasswordPage />;
}
