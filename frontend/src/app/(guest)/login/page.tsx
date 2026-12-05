import { pageMetadata } from "@/shared/seo/metadata";
import { LoginPage } from "@/app/authPages";

export const metadata = pageMetadata("/login");

export default function Page() {
  return <LoginPage />;
}
