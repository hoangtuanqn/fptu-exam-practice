import { Link } from "react-router-dom";
import { Check, Minus, X } from "lucide-react";
import type { AttemptQuestion, Outcome } from "@/features/history/types";
import { Empty } from "@/shared/ui/Feedback";
import { RevealAnswer } from "@/shared/ui/RevealAnswer";

const STYLE: Record<Outcome, { box: string; icon: typeof Check; label: string }> = {
  correct: { box: "border-emerald-200 bg-emerald-50/60", icon: Check, label: "Đúng" },
  wrong: { box: "border-rose-200 bg-rose-50/60", icon: X, label: "Sai" },
  skipped: { box: "border-slate-200 bg-slate-50", icon: Minus, label: "Chưa làm" },
  ungraded: { box: "border-slate-200 bg-surface-container-lowest", icon: Minus, label: "Chưa có đáp án" },
};

const TEXT: Record<Outcome, string> = {
  correct: "text-emerald-700",
  wrong: "text-rose-700",
  skipped: "text-slate-500",
  ungraded: "text-slate-500",
};

const show = (list: string[]) => (list.length ? list.join(", ") : "—");

// Lưới các câu: số câu, đáp án đã chọn, đáp án đúng, kết quả
export function QuestionResultGrid({ items, hrefFor, loadAnswer }: { items: AttemptQuestion[]; hrefFor?: (n: number) => string; loadAnswer?: (n: number) => Promise<string[]> }) {
  if (items.length === 0) return <Empty title="Không có câu nào trong mục này" />;

  return (
    <ul className="grid grid-cols-2 gap-2 p-3 sm:gap-3 sm:p-5 lg:grid-cols-3">
      {items.map((q) => {
        const { box, icon: Icon, label } = STYLE[q.outcome];
        return (
          <li key={q.number} className={`rounded-lg border px-3 py-2.5 sm:px-4 sm:py-3 ${box}`}>
            <div className="flex items-center justify-between">
              {hrefFor ? (
                <Link to={hrefFor(q.number)} className="text-sm font-semibold text-slate-900 hover:underline sm:text-base">
                  Câu {q.number}
                </Link>
              ) : (
                <span className="text-sm font-semibold text-slate-900 sm:text-base">Câu {q.number}</span>
              )}
              <span className={`inline-flex items-center gap-1 text-xs font-medium ${TEXT[q.outcome]}`}>
                <Icon size={14} /> <span className="hidden sm:inline">{label}</span>
              </span>
            </div>
            <dl className="mt-1.5 space-y-0.5 text-xs sm:mt-2 sm:text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Bạn chọn</dt>
                <dd className="font-medium text-slate-800">{show(q.chosen)}</dd>
              </div>
              <div className="flex min-h-10 items-center justify-between gap-3">
                <dt className="text-slate-500">Đáp án đúng</dt>
                <dd className="font-medium text-slate-800">
                  {/* Trả lời đúng thì đáp án đúng chính là câu đã chọn; còn lại bấm mới tải */}
                  {q.correct.length > 0 || q.outcome === "ungraded" || !loadAnswer ? (
                    show(q.correct)
                  ) : q.outcome === "correct" ? (
                    show(q.chosen)
                  ) : (
                    <RevealAnswer load={() => loadAnswer(q.number)} label="Xem" prefix="" />
                  )}
                </dd>
              </div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
