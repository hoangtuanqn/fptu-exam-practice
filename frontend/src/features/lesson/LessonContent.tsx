import { Markdown } from "@/shared/ui/Markdown";

// Bài học trình bày như giáo trình: ## là mục đánh số, ### là mục con (Markdown đổi chúng thành h3, h4), > là ghi chú đề thi
export function LessonContent({ content }: { content: string }) {
  return (
    <div className="[&_.text-sm]:text-base [&_.text-sm]:leading-7 [&_blockquote]:border-slate-400 [&_blockquote]:bg-slate-100 [&_blockquote]:text-slate-800 [&_h3]:mt-10 [&_h3]:border-b [&_h3]:border-outline-variant [&_h3]:pb-2 [&_h3]:text-xl [&_h4]:mt-6 [&_h4]:text-base [&_h4]:normal-case [&_h4]:tracking-normal [&_h4]:text-slate-900 [&_pre]:leading-snug [&_table]:text-sm">
      <Markdown figures>{content}</Markdown>
    </div>
  );
}
