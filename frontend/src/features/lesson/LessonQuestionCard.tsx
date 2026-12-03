import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { errorMessage } from "@/shared/api/errors";
import { useToast } from "@/shared/context/ToastContext";
import { Button } from "@/shared/ui/Button";
import { Card } from "@/shared/ui/Card";
import { ProtectedImg } from "@/shared/ui/ProtectedImg";
import { lessonApi, type LessonQuestion } from "./lesson.api";

interface Props {
  lessonId: number;
  question: LessonQuestion;
  index: number;
  onResult: (correct: boolean) => void;
}

// Một câu của bài: câu một đáp án chấm ngay khi chọn, câu nhiều đáp án chọn đủ rồi bấm Kiểm tra
export function LessonQuestionCard({ lessonId, question, index, onResult }: Props) {
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>([]);
  const [result, setResult] = useState<{ correct: boolean; answer: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const multiple = question.chooseCount > 1;
  const letters = Array.from({ length: question.optionCount }, (_, i) => String.fromCharCode(65 + i));

  const check = async (answers: string[]) => {
    setBusy(true);
    try {
      const r = await lessonApi.check(lessonId, question.id, answers);
      setResult(r);
      onResult(r.correct);
    } catch (err) {
      toast.error(errorMessage(err, "Chưa chấm được câu này. Bạn thử lại nhé."));
    } finally {
      setBusy(false);
    }
  };

  const choose = (letter: string) => {
    if (!multiple) {
      setPicked([letter]);
      void check([letter]);
    } else setPicked((p) => (p.includes(letter) ? p.filter((x) => x !== letter) : [...p, letter]));
  };

  const tone = (letter: string) => {
    if (result?.answer.includes(letter)) return "border-emerald-600 bg-emerald-50 text-emerald-900";
    if (result && picked.includes(letter)) return "border-rose-600 bg-rose-50 text-rose-900";
    return picked.includes(letter) ? "border-primary bg-primary/10 text-on-surface" : "border-outline-variant text-on-surface";
  };

  return (
    <Card className="overflow-hidden">
      <p className="md-label-large border-b border-outline-variant bg-surface-container-low px-4 py-2.5 text-on-surface-variant">
        Câu {index}
        {multiple && ` · chọn ${question.chooseCount} đáp án`}
      </p>
      <ProtectedImg src={question.imageUrl} alt={`Câu hỏi ${index}`} loading="lazy" className="block h-auto w-full" />
      <div className="flex flex-wrap items-center gap-2 p-4">
        {letters.map((letter) => (
          <button
            key={letter}
            type="button"
            aria-pressed={picked.includes(letter)}
            disabled={busy || !!result}
            onClick={() => choose(letter)}
            className={`md-title-medium h-12 min-w-14 flex-1 rounded-xl border-2 transition-colors enabled:hover:border-primary ${tone(letter)}`}
          >
            {letter}
          </button>
        ))}
        {multiple && !result && (
          <Button variant="tonal" disabled={busy || picked.length !== question.chooseCount} onClick={() => void check(picked)}>
            Kiểm tra
          </Button>
        )}
        <span role="status" className="md-title-small flex w-full items-center gap-1.5 empty:hidden">
          {result &&
            (result.correct ? (
              <span className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 size={18} /> Đúng
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-rose-700">
                <XCircle size={18} /> Đáp án: {result.answer.join(", ")}
              </span>
            ))}
        </span>
      </div>
    </Card>
  );
}
