import { pageMetadata } from "@/shared/seo/metadata";
import LoginPage from "@/features/auth/pages/LoginPage";

export const metadata = pageMetadata("/login");

export default function Page() {
  return <LoginPage />;
}
