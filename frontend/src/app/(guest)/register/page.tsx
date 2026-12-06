import { pageMetadata } from "@/shared/seo/metadata";
import RegisterPage from "@/features/auth/pages/RegisterPage";

export const metadata = pageMetadata("/register");

export default function Page() {
  return <RegisterPage />;
}
