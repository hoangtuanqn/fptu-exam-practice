import { ChevronDown } from "lucide-react";
import { Link } from "@/shared/router";
import { JsonLd } from "@/shared/seo/JsonLd";
import { FAQ_ITEMS } from "./faq";

// Khối "Câu hỏi thường gặp" dựng ở máy chủ: chữ nằm sẵn trong HTML (thẻ details chỉ gập lại, không ẩn khỏi trình thu thập).
// Dữ liệu có cấu trúc lấy từ cùng danh sách nên luôn khớp chữ hiển thị. Kèm vài liên kết nội bộ tới các phần khác của web.
export function FaqSection({ links }: { links?: { code: string }[] }) {
  return (
    <section aria-labelledby="faq-title" className="mx-auto w-full max-w-3xl px-5 py-10">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ_ITEMS.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />
      <h2 id="faq-title" className="md-headline-small text-center text-on-surface">
        Câu hỏi thường gặp
      </h2>
      <div className="mt-6 divide-y divide-outline-variant overflow-hidden rounded-m3-md border border-outline-variant">
        {FAQ_ITEMS.map(([q, a]) => (
          <details key={q} className="group">
            <summary className="md-state md-title-small flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-on-surface [&::-webkit-details-marker]:hidden">
              {q}
              <ChevronDown size={18} aria-hidden className="shrink-0 text-on-surface-variant transition-transform group-open:rotate-180" />
            </summary>
            <p className="md-body-medium px-4 pb-4 text-on-surface-variant">{a}</p>
          </details>
        ))}
      </div>
      <nav aria-label="Ôn thi FE" className="md-body-medium mt-6 flex flex-wrap justify-center gap-x-4 gap-y-1 text-primary">
        <Link to="/learn" className="inline-flex min-h-10 items-center underline-offset-2 hover:underline">Bài học ôn thi FE theo chương</Link>
        <Link to="/flashcard" className="inline-flex min-h-10 items-center underline-offset-2 hover:underline">Flashcard ôn thi FE</Link>
        <Link to="/features" className="inline-flex min-h-10 items-center underline-offset-2 hover:underline">Tính năng luyện đề FE</Link>
        {links?.map((s) => (
          <a key={s.code} href={`/mon/${s.code.toLowerCase()}/`} className="inline-flex min-h-10 items-center underline-offset-2 hover:underline">
            Đề thi FE {s.code} có đáp án
          </a>
        ))}
      </nav>
    </section>
  );
}
