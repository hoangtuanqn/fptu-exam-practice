import { pageMetadata } from "@/shared/seo/metadata";
import { GithubCallbackPage } from "@/app/authPages";

export const metadata = pageMetadata("/auth/github/callback");

export default function Page() {
  return <GithubCallbackPage />;
}
