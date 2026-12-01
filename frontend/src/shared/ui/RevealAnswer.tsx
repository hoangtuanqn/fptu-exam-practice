import { useState } from "react";
import { Eye } from "lucide-react";
import { errorMessage } from "@/shared/api/errors";
import { useToast } from "@/shared/context/ToastContext";
import { Button } from "./Button";

/** Đáp án một câu, chỉ tải khi người xem bấm. */
export function RevealAnswer({ load, label = "Xem đáp án", prefix = "Đáp án: " }: { load: () => Promise<string[]>; label?: string; prefix?: string }) {
  const toast = useToast();
  const [answer, setAnswer] = useState<string[] | "loading" | null>(null);

  const show = () => {
    setAnswer("loading");
    load()
      .then(setAnswer)
      .catch((err: unknown) => {
        setAnswer(null);
        toast.error(errorMessage(err, "Chưa tải được đáp án, bạn thử lại nhé"));
      });
  };

  return (
    <span className="inline-flex min-h-10 items-center">
      {Array.isArray(answer) ? (
        <span className="md-body-medium text-on-surface" aria-live="polite">
          {prefix}
          <b>{answer.length > 0 ? answer.join(" ") : "chưa có"}</b>
        </span>
      ) : (
        <Button size="sm" variant="text" onClick={show} disabled={answer === "loading"}>
          <Eye size={15} /> {answer === "loading" ? "Đang tải…" : label}
        </Button>
      )}
    </span>
  );
}
