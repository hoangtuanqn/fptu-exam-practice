import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { UserDetailPage } from "@/app/admin/adminPages";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return pageMetadata(`/admin/users/${(await params).id}`);
}

export default function Page() {
  return <UserDetailPage />;
}
