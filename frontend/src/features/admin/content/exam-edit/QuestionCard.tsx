import { useMemo } from "react";
import { RotateCcw, X } from "lucide-react";
import type { ExamQuestionAdmin } from "@/features/admin/api/admin.api";
import { Badge } from "@/shared/ui/Badge";
import { ProtectedImg } from "@/shared/ui/ProtectedImg";
import { lettersOf } from "./answers";

export function QuestionCard({ q, answer, isReference, dirty, onToggle, onClear, onReference, onReset, onZoom, onApprove }: {
  q: ExamQuestionAdmin;
  answer: string;
  isReference: boolean;
  dirty: boolean;
  onToggle: (letter: string) => void;
  onClear: () => void;
  onReference: (v: boolean) => void;
  onReset: () => void;
  onZoom: () => void;
  onApprove: () => void;
}) {
  const picked = lettersOf(answer);
  const options = useMemo(() => {
    const max = Math.max("F".charCodeAt(0), ...picked.map((l) => l.charCodeAt(0)));
    return Array.from({ length: max - 64 }, (_, i) => String.fromCharCode(65 + i));
  }, [picked]);
  const missing = !isReference && picked.length === 0;

  return (
    <div id={`q-${q.number}`} className={`overflow-hidden rounded-2xl border bg-surface-container-lowest shadow-soft transition ${dirty ? "border-amber-300 ring-2 ring-amber-100" : missing ? "border-rose-200" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-serif text-lg font-semibold text-slate-900">Câu {q.number}</span>
          {isReference && <Badge tone="warning">Tài liệu tham khảo</Badge>}
          {dirty && <Badge tone="info">Đã sửa</Badge>}
          {missing && !dirty && <Badge tone="danger">Chưa có đáp án</Badge>}
          {typeof q.examCount === "number" && <Badge tone="info">Có trong {q.examCount} đề</Badge>}
          {q.needsReview && <Badge tone="warning">Đáp án kho cần duyệt</Badge>}
          {q.needsReview && !dirty && !isReference && q.answer && (
            <button type="button" onClick={onApprove} className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 transition hover:border-amber-400 disabled:opacity-50">
              Duyệt đáp án
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {dirty && (
            <button onClick={onReset} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
              <RotateCcw size={12} /> Hoàn tác
            </button>
          )}
        </div>
      </div>

      <button type="button" onClick={onZoom} className="block w-full bg-slate-50 p-2" title="Bấm để xem ảnh lớn">
        <ProtectedImg src={q.imageUrl} alt={`Câu ${q.number}`} loading="lazy" className="mx-auto max-h-[460px] w-auto max-w-full rounded-lg object-contain" />
      </button>

      <div className="space-y-3 px-4 py-3">
        {!isReference && (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {options.map((l) => {
                const on = picked.includes(l);
                return (
                  <button
                    key={l}
                    type="button"
                   
                    aria-pressed={on}
                    onClick={() => onToggle(l)}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border text-sm font-bold transition active:scale-95 disabled:opacity-40 ${
                      on ? "border-brand-600 bg-primary-container text-on-primary-container shadow-md shadow-brand-500/30" : "border-slate-200 bg-surface-container-lowest text-slate-600 hover:border-brand-300 hover:bg-brand-50"
                    }`}
                  >
                    {l}
                  </button>
                );
              })}
              {picked.length > 0 && (
                <button type="button" onClick={onClear} className="ml-1 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600">
                  <X size={12} /> Xoá
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">Bấm nhiều chữ cho câu có nhiều đáp án đúng.</p>
          </div>
        )}
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-500">
          <input type="checkbox" checked={isReference} onChange={(e) => onReference(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Đây là ảnh tài liệu tham khảo, không phải câu hỏi (không chấm điểm)
        </label>
      </div>
    </div>
  );
}
