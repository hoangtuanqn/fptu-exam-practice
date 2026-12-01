import { Check, CheckCircle2, XCircle } from "lucide-react";
import type { Question } from "@/features/practice/types.ts";
import { hasAnswer, isCorrect } from "@/features/practice/utils/question";
import { Button } from "@/shared/ui/Button";
import { Kbd } from "@/shared/ui/Kbd";

interface Props {
  question: Question;
  selected: string[];
  revealed: boolean;
  canCheck: boolean; // luyện tập: đã chọn nhưng chưa chốt
  onCheck: () => void;
}

// Ô trạng thái có CHIỀU CAO CỐ ĐỊNH: hiện nút "Xác nhận" hoặc kết quả đúng/sai.
// Luôn chiếm đúng một chỗ nên bố cục không bị giật khi nội dung đổi.
export function AnswerStatus({ question, selected, revealed, canCheck, onCheck }: Props) {
  return (
    <div className="flex h-10 min-w-0 items-center lg:min-w-44">
      {canCheck ? (
        <Button variant="filled" size="sm" className="!h-10" onClick={onCheck}>
          <Check size={16} />
          Xác nhận
          <span className="hidden lg:inline">
            <Kbd>Enter</Kbd>
          </span>
        </Button>
      ) : revealed ? (
        hasAnswer(question) && question.correct.length > 0 ? (
          <Result right={isCorrect(question, selected)} correct={question.correct} />
        ) : hasAnswer(question) ? (
          <span className="md-body-medium text-on-surface-variant">Đang tải đáp án…</span>
        ) : (
          <span className="md-body-medium text-on-surface-variant">Chưa có đáp án</span>
        )
      ) : null}
    </div>
  );
}

function Result({ right, correct }: { right: boolean; correct: string[] }) {
  const Icon = right ? CheckCircle2 : XCircle;
  const tone = right ? "bg-success-container text-on-success-container" : "bg-error-container text-on-error-container";

  return (
    <div role="status" className={`md-label-large flex h-10 min-w-0 items-center gap-2 rounded-m3-sm px-3 ${tone}`}>
      <Icon size={18} className="shrink-0 max-[359px]:hidden" />
      {/* Hẹp quá thì xuống hai dòng (vừa khung cao 40dp) thay vì tràn đè lên nút Trước / Tiếp */}
      <span className="min-w-0 leading-tight">
        {right ? (
          "Chính xác"
        ) : (
          <>
            Đáp án đúng: <b>{correct.join(" ")}</b>
          </>
        )}
      </span>
    </div>
  );
}
