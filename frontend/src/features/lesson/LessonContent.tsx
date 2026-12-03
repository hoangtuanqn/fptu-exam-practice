import { BookOpenText, Coffee, Eye, KeyRound, Star, TriangleAlert, type LucideIcon } from "lucide-react";
import { Markdown } from "@/shared/ui/Markdown";

// Sáu phần cố định của một bài (tiêu đề "### ..." trong markdown, xem prompt soạn bài): mỗi phần một thẻ, tên hiển thị và màu riêng
const SECTIONS: Record<string, { label: string; icon: LucideIcon; card: string; chip: string }> = {
  "Vấn đề": { label: "Chuyện là thế này", icon: Coffee, card: "border-amber-200 bg-amber-50/70", chip: "bg-amber-100 text-amber-800" },
  "Hiểu nhanh": { label: "Hiểu trong vài phút", icon: BookOpenText, card: "border-outline-variant bg-surface-container-lowest", chip: "bg-brand-100 text-brand-800" },
  "Nhìn là hiểu": { label: "Nhìn là hiểu", icon: Eye, card: "border-outline-variant bg-surface-container-lowest", chip: "bg-sky-100 text-sky-800" },
  "Dễ nhầm": { label: "Chỗ dễ mất điểm", icon: TriangleAlert, card: "border-rose-200 bg-surface-container-lowest", chip: "bg-rose-100 text-rose-800" },
  "Từ khoá nhận diện": { label: "Thấy trong đề là nhận ra", icon: KeyRound, card: "border-outline-variant bg-surface-container-lowest", chip: "bg-violet-100 text-violet-800" },
  "Nhớ 3 điều": { label: "Mang vào phòng thi", icon: Star, card: "border-emerald-200 bg-emerald-50/70", chip: "bg-emerald-100 text-emerald-800" },
};
const FALLBACK = { icon: BookOpenText, card: "border-outline-variant bg-surface-container-lowest", chip: "bg-brand-100 text-brand-800" };

export function LessonContent({ content }: { content: string }) {
  // split giữ lại tên phần: [mở đầu, tên, thân, tên, thân, ...]
  const [intro = "", ...rest] = content.split(/^### +(.+?)\s*$/m);
  const parts = rest.flatMap((name, i) => (i % 2 === 0 ? [{ name, body: rest[i + 1]?.trim() ?? "" }] : []));

  return (
    <div className="space-y-4 [&_.text-sm]:text-base [&_.text-sm]:leading-7 [&_h5]:mt-5 [&_h5]:border-l-4 [&_h5]:border-[#ffc61f] [&_h5]:pl-3 [&_table]:text-sm">
      {intro.trim() && <Markdown plainDiagrams>{intro}</Markdown>}
      {parts.map(({ name, body }) => {
        const s = SECTIONS[name] ?? { ...FALLBACK, label: name };
        return (
          <section key={name} className={`rounded-2xl border p-4 sm:p-6 ${s.card}`}>
            <h2 className="mb-3 flex items-center gap-3">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${s.chip}`}>
                <s.icon size={18} aria-hidden />
              </span>
              <span className="md-title-large text-on-surface">{s.label}</span>
            </h2>
            <Markdown plainDiagrams>{body}</Markdown>
          </section>
        );
      })}
    </div>
  );
}
