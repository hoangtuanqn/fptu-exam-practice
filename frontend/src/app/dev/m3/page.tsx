import { notFound } from "next/navigation";
import { M3Gallery } from "@/app/privatePages";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata = pageMetadata("/dev/m3");

export default function Page() {
  // privatePages là module client: server không biết M3Gallery null hay không nên kiểm tra môi trường
  if (process.env.NODE_ENV !== "development") notFound();
  return <M3Gallery />;
}
