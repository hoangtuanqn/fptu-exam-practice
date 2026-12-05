import { pageMetadata } from "@/shared/seo/metadata";
import { RegisterPage } from "@/app/authPages";

export const metadata = pageMetadata("/register");

export default function Page() {
  return <RegisterPage />;
}
