import { pageMetadata } from "@/shared/seo/metadata";
import { UsersPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/users");

export default function Page() {
  return <UsersPage />;
}
