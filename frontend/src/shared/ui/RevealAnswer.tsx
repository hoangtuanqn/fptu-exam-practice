import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { errorMessage } from "@/shared/api/errors";
import { useToast } from "@/shared/context/ToastContext";
import { Button } from "./Button";

const DWELL_MS = 500; // tự tải khi câu nằm trên màn hình chừng này: lướt nhanh qua thì không gọi

/** Đáp án một câu, chỉ tải khi người xem bấm; `auto` (đã bật "Hiện đáp án") thì tải khi câu cuộn tới màn hình. */
export function RevealAnswer({ load, auto = false, label = "Xem đáp án", prefix = "Đáp án: " }: { load: () => Promise<string[]>; auto?: boolean; label?: string; prefix?: string }) {
  const toast = useToast();
  const [answer, setAnswer] = useState<string[] | "loading" | null>(null);
  const [node, setNode] = useState<HTMLSpanElement | null>(null);

  const show = () => {
    setAnswer("loading");
    load()
      .then(setAnswer)
      .catch((err: unknown) => {
        setAnswer(null);
        toast.error(errorMessage(err, "Chưa tải được đáp án, bạn thử lại nhé"));
      });
  };

  useEffect(() => {
    if (!auto || !node) return;
    let timer: number | undefined;
    const io = new IntersectionObserver((entries) => {
      window.clearTimeout(timer);
      if (!entries.at(-1)?.isIntersecting) return;
      timer = window.setTimeout(() => {
        io.disconnect(); // mỗi câu tự tải một lần; lỗi thì còn nút bấm
        show();
      }, DWELL_MS);
    });
    io.observe(node);
    return () => {
      window.clearTimeout(timer);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, node]);

  return (
    <span ref={setNode} className="inline-flex min-h-10 items-center">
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
