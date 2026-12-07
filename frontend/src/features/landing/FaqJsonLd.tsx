import { JsonLd } from "@/shared/seo/JsonLd";
import { FAQ_ITEMS } from "./faq";

// Chỉ dùng trong trang server (page.tsx): thẻ script trong component chạy ở trình duyệt không được thực thi và React cảnh báo.
export function FaqJsonLd() {
  return <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ_ITEMS.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />;
}
