import type { Metadata } from "next";
import { pageMetadata } from "@/shared/seo/metadata";
import { MaterialResultPage } from "@/app/privatePages";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return pageMetadata(`/account/materials/${id}`);
}

export default function Page() {
  return <MaterialResultPage />;
}
