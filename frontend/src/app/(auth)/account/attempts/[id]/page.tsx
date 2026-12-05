import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { AttemptDetailPage } from "@/app/privatePages";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return pageMetadata(`/account/attempts/${id}`);
}

export default function Page() {
  return <AttemptDetailPage />;
}
