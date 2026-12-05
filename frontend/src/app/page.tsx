import { pageMetadata } from "@/shared/seo/metadata";
import { brand } from "../../brand.config";

export const metadata = pageMetadata("/");

// Trang tạm trong lúc chuyển sang Next
export default function Page() {
  return (
    <main className="p-6">
      <h1 className="md-headline-large">{brand.title}</h1>
      <p className="md-body-large">{brand.slogan}</p>
    </main>
  );
}
