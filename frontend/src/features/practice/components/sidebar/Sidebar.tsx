import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, LayoutGrid, Lightbulb } from "lucide-react";
import type { Quiz } from "@/features/practice/hooks/useQuiz";
import { useKeydown } from "@/features/practice/hooks/useKeydown";
import { useRapidNavHint } from "@/features/practice/hooks/useRapidNavHint";
import { nextUnanswered } from "@/features/practice/utils/unanswered";
import { Button } from "@/shared/ui/Button";
import { Kbd } from "@/shared/ui/Kbd";
import { AnswerOptions } from "@/features/practice/components/quiz/AnswerOptions";
import { RevealButton, type FlashcardView } from "@/features/practice/components/quiz/FlashcardAnswer";
import { JumpForm } from "./JumpForm";
import { Legend } from "./Legend";
import { NavButtons } from "./NavButtons";
import { QuestionGrid } from "./QuestionGrid";
import { useSeason } from "@/shared/season/SeasonContext";
import { XmasGift, XmasTree } from "@/shared/season/XmasArt";

// Nút nhỏ "Câu 5/40" (điện thoại: nằm ngang phía trên; máy tính: viên thuốc dọc ở mép trái, cách mép).
// Bấm vào thì bung ra bảng số câu lớn để nhảy tới câu bất kỳ, chọn xong tự đóng (bấm ra ngoài hoặc Esc cũng đóng).
const SEEN_KEY = "practice_question_list_seen";
const wasSeen = () => {
  if (typeof window === "undefined") return true; // server render: không có localStorage
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true; // không đọc được thì khỏi nhắc
  }
};

interface Props {
  quiz: Quiz;
  onSubmit?: () => void;
  jump?: boolean;
  flashcard?: FlashcardView;
  before?: ReactNode; // cùng hàng với nút số câu trên điện thoại, máy tính bảng cầm dọc (màn khác đã có chỗ trong khung câu hỏi)
  after?: ReactNode;
  always?: boolean; // hiện before/after ở mọi cỡ màn
}

export function Sidebar({ quiz, onSubmit, jump, flashcard, before, after, always }: Props) {
  const [open, setOpen] = useState(false);
  const { showDecor } = useSeason();
  const [seen, setSeen] = useState(wasSeen); // đã từng mở danh sách: thôi chấm tròn nhấp nháy gợi ý bấm vào
  const toggle = () => {
    if (hint.show) hint.dismiss();
    setOpen((o) => !o);
    if (!seen) {
      setSeen(true);
      try {
        localStorage.setItem(SEEN_KEY, "1");
      } catch {
        /* không lưu được thì thôi */
      }
    }
  };
  useKeydown((e) => open && e.key === "Escape" && setOpen(false));
  // Đang thi tính giờ thì không làm phiền; luyện tập và flashcard thì gợi ý khi bấm Trước/Tiếp liên tục
  const hint = useRapidNavHint(quiz.current, quiz.mode === "practice");
  useKeydown((e) => hint.show && e.key === "Escape" && hint.dismiss());

  const question = quiz.questions[quiz.current];
  const count = Math.max(quiz.total, quiz.slots);
  const nextUnansweredAt = nextUnanswered(quiz.questions, quiz.answers, quiz.current);
  const done = quiz.result ? quiz.result.correct : Object.values(quiz.answers).filter((a) => a.length > 0).length;

  // Xoay ngang: nút số câu nằm đè lên đầu trái thanh dưới của khung câu hỏi (không tốn thêm hàng nào)
  return (
    <nav aria-label="Câu hỏi" className={`relative flex shrink-0 items-center gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:flex-col lg:items-stretch lg:px-0 lg:pb-4 lg:pl-4 lg:pt-4 ${always ? "" : "land:absolute land:bottom-[calc(env(safe-area-inset-bottom)+1rem)] land:left-[calc(env(safe-area-inset-left)+0.75rem)] land:p-0"} ${open ? "z-40" : "z-10"}`}>
      {before && <div className={`flex shrink-0 ${always ? "lg:justify-center" : "lg:hidden land:hidden"}`}>{before}</div>}
      <button
        onClick={toggle}
        aria-expanded={open}
        title="Danh sách câu"
        className="md-state md-label-medium panel-qlist-toggle"
      >
        {!seen && (
          <span aria-hidden className="absolute -right-1 -top-1 flex h-3 w-3 lg:right-auto lg:left-[calc(100%-1.25rem)] lg:top-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-primary" />
          </span>
        )}
        <LayoutGrid size={16} />
        <span className="whitespace-nowrap tabular-nums lg:text-center">
          {/* Xoay ngang: nút nằm đè lên thanh đáp án nên phải ngắn, chỉ còn "5/40" */}
          <span className="land:sr-only">Câu </span>
          {quiz.current + 1}
          <span className="lg:block">/{count}</span>
        </span>
        <ChevronDown size={14} className={`lg:hidden land:hidden ${open ? "rotate-180" : ""}`} />
        <ChevronRight size={14} className={`hidden lg:block ${open ? "rotate-180" : ""}`} />
      </button>

      {after && <div className={`ml-auto flex shrink-0 lg:ml-0 lg:justify-center ${always ? "" : "lg:hidden land:hidden"}`}>{after}</div>}

      {/* Màn hình rộng: đáp án A–H xếp dọc ngay dưới nút danh sách câu, nút nhỏ để dành chỗ cho đề (màn nhỏ: đáp án ở thanh dưới).
          Trước / Tiếp nằm liền dưới đáp án để chọn xong bấm luôn. Đáp án quá dài thì cuộn, hai nút Trước / Tiếp luôn thấy. */}
      {question && (
        <div className="mt-2 hidden max-h-[calc(100dvh-12rem)] w-full flex-col items-center rounded-2xl border border-outline-variant bg-surface-container-lowest px-1.5 py-2 shadow-sm lg:flex">
          <div className="flex min-h-0 w-full flex-col items-center overflow-x-hidden overflow-y-auto">
            {flashcard ? (
              <div className="flex flex-col items-center gap-2 py-1">
                <RevealButton {...flashcard} iconOnly />
              </div>
            ) : (
              <AnswerOptions vertical question={question} selected={quiz.answers[question.number] ?? []} revealed={quiz.isRevealed(question)} onChoose={(opt) => quiz.choose(question, opt)} />
            )}
          </div>
          <NavButtons hasPrev={quiz.current > 0} hasNext={quiz.current < quiz.slots - 1} onPrev={quiz.prev} onNext={quiz.next} onSubmit={onSubmit} />
        </div>
      )}

      {/* Mùa Giáng sinh: cây thông + quà nhỏ, tĩnh, mờ. Nằm trong luồng NGAY DƯỚI khung đáp án (chỗ riêng, không phủ lên nút nào),
          và chỉ hiện khi cột đủ cao (index.css: .xmas-exam-corner, từ 1024px rộng và 820px cao) */}
      {showDecor && (
        <div aria-hidden className="xmas-exam-corner pointer-events-none mt-3 items-end justify-center gap-0.5 opacity-60">
          <XmasGift className="h-3.5 w-3.5" />
          <XmasTree className="h-7 w-auto" />
          <XmasGift tone="green" className="h-3 w-3" />
        </div>
      )}

      {hint.show && !open && (
        <div role="status" className="absolute left-2 right-2 top-full z-10 mt-1 space-y-2 rounded-2xl border border-primary bg-surface p-3 shadow-lg lg:left-full lg:right-auto lg:top-4 lg:ml-2 lg:mt-0 lg:w-72 land:bottom-full land:left-0 land:right-auto land:top-auto land:mb-3 land:w-72">
          <p className="md-label-large flex items-center gap-2 text-on-surface">
            <Lightbulb size={16} className="shrink-0 text-primary" />
            Muốn tới một câu nào đó?
          </p>
          <p className="md-body-small text-on-surface-variant">
            Bấm nút <b>Câu {quiz.current + 1}/{count}</b> để mở danh sách và chọn câu ngay{jump ? ", hoặc gõ số câu rồi Enter" : ""}. Không cần bấm Trước/Tiếp nhiều lần.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="text" size="sm" onClick={hint.dismiss}>
              Đã hiểu
            </Button>
            <Button size="sm" onClick={toggle}>
              Mở danh sách
            </Button>
          </div>
        </div>
      )}

      {open && (
        <>
          <button aria-label="Đóng danh sách câu" onClick={() => setOpen(false)} className="fixed inset-0 cursor-default max-sm:bg-scrim/32 land:bg-scrim/32" tabIndex={-1} />
          {/* Điện thoại (cầm dọc hoặc xoay ngang): danh sách mở từ đáy màn hình; rộng hơn thì xổ cạnh nút như cũ */}
          <div className="absolute left-2 right-2 top-full z-10 mt-1 space-y-3 rounded-2xl border border-outline-variant bg-surface p-3 shadow-lg lg:left-full lg:right-auto lg:top-4 lg:ml-2 lg:mt-0 lg:w-[30rem] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:mt-0 max-sm:rounded-b-none max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] land:fixed land:inset-x-0 land:bottom-0 land:top-auto land:mt-0 land:max-h-[90dvh] land:overflow-y-auto land:rounded-b-none">
            <div className="md-label-large flex justify-between text-on-surface-variant">
              <span>Danh sách câu</span>
              <span className="tabular-nums">{quiz.result ? `Đúng ${done}/${count}` : `Đã làm ${done}/${count}`}</span>
            </div>
            {jump && <JumpForm max={count} onJump={(i) => { quiz.goTo(i); setOpen(false); }} />}
            <QuestionGrid
              questions={quiz.questions}
              answers={quiz.answers}
              checked={quiz.checked}
              flagged={quiz.flagged}
              submitted={quiz.submitted}
              current={quiz.current}
              total={quiz.total}
              locked={quiz.trialLocked}
              onSelect={(i) => {
                quiz.goTo(i);
                setOpen(false);
              }}
            />
            {!quiz.submitted && nextUnansweredAt >= 0 && (
              <Button
                variant="tonal"
                size="sm"
                className="w-full"
                onClick={() => {
                  quiz.goTo(nextUnansweredAt);
                  setOpen(false);
                }}
              >
                Tới câu chưa làm tiếp theo
                <span className="hidden lg:inline">
                  <Kbd>N</Kbd>
                </span>
              </Button>
            )}
            <Legend mode={quiz.mode} submitted={quiz.submitted} />
          </div>
        </>
      )}
    </nav>
  );
}
