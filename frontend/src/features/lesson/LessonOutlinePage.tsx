"use client";

import { useEffect, useState } from "react";
import { Link, useParams } from "@/shared/router";
import { BookOpen, CheckCircle2, ListChecks, Lock } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useViewerApi } from "@/features/auth/useViewerApi";
import { Footer } from "@/shared/layout/Footer";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { Button, buttonClass } from "@/shared/ui/Button";
import { Empty, ErrorBox, Loading } from "@/shared/ui/Feedback";
import { formatCredit, formatDate } from "@/shared/utils/formatters";
import { BuyPassDialog } from "./BuyPassDialog";
import { doneLessons, lessonApi, type LessonOutline } from "./lesson.api";

// /learn/:code: các chương và bài của môn. Khách đọc được bài chương học thử; bài khác và luyện đề phải đăng nhập.
export default function LessonOutlinePage({ initial }: { initial: LessonOutline }) {
  const code = (useParams().code ?? "").toUpperCase();
  const { user } = useAuth();
  const q = useViewerApi(() => lessonApi.outline(code), [code], initial);
  const [buying, setBuying] = useState(false);
  const pass = q.data?.pass;
  const openBuy = () => setBuying(true);
  // Tiến độ nằm ở localStorage, server không có: đọc sau khi hydrate
  const [done, setDone] = useState(() => new Set<string>());
  useEffect(() => setDone(doneLessons()), [code]);
  const all = q.data?.chapters.flatMap((c) => c.lessons) ?? [];
  const learned = all.filter((l) => done.has(l.id)).length;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8">
        {/* Người có token: giấu bản khách (khoá bài, nút mua) đến khi có dữ liệu của chính họ */}
        {q.stale && q.failed ? (
          <ErrorBox message={q.failed} onRetry={q.reload} />
        ) : (
        <div className={q.stale ? "invisible space-y-6" : "space-y-6"} data-guest-only={!user || undefined}>
        <header className="border-b border-outline-variant pb-5">
          <p className="md-label-large text-on-surface-variant">Môn {code}</p>
          <h1 className="md-headline-large mt-1 text-on-surface">
            <Link to="/learn">Bí Kíp FE</Link>
          </h1>
          <p className="md-body-large mt-2 text-on-surface-variant">Mỗi bài vài phút, chỉ dạy đúng thứ đề hỏi. Đọc xong là làm được ngay.</p>
          {all.length > 0 && (
            <>
              <p className="md-label-large mt-5">
                Đã học {learned}/{all.length} bài
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(learned / all.length) * 100}%` }} />
              </div>
            </>
          )}
          {pass?.expiresAt ? (
            <p className="md-body-medium mt-4 flex flex-wrap items-center gap-3 text-on-surface-variant">
              Đã mở khoá, dùng đến {formatDate(pass.expiresAt)}.
              <Button variant="text" onClick={openBuy}>
                Mua thêm {pass.days} ngày
              </Button>
            </p>
          ) : (
            pass &&
            all.some((l) => l.locked) &&
            (pass.forSale ? (
              <Button variant="filled" className="mt-4" onClick={openBuy}>
                <Lock size={16} /> Mở khoá môn này: {formatCredit(pass.price)}, {pass.days} ngày
              </Button>
            ) : (
              <p className="md-body-medium mt-4 text-on-surface-variant">Sắp mở bán.</p>
            ))
          )}
        </header>
        {q.error ? (
          <ErrorBox message={q.error} onRetry={q.reload} />
        ) : !q.data ? (
          <Loading />
        ) : q.data.chapters.length === 0 ? (
          <Empty icon={BookOpen} title={`Môn ${code} chưa có bài học`}>
            Bạn quay lại sau nhé.
          </Empty>
        ) : (
          q.data.chapters.map((chapter) => (
            <section key={chapter.number} aria-label={chapter.title}>
              <p className="md-label-large text-primary">{chapter.number ? `Chương ${chapter.number}` : "Ngoài chương"}</p>
              <h2 className="md-title-large mb-3 text-on-surface">{chapter.title}</h2>
              {chapter.lessons[0]!.locked ? (
                <Button variant="tonal" className="mb-3" onClick={openBuy} disabled={!pass?.forSale}>
                  <Lock size={16} /> Luyện cả chương · {chapter.lessons.reduce((sum, l) => sum + l.questionCount, 0)} câu
                </Button>
              ) : (
                <Link to={`/learn/lessons/${chapter.lessons[0]!.id}/chapter-practice`} className={buttonClass({ variant: "tonal", className: "mb-3" })}>
                  <ListChecks size={16} /> Luyện cả chương · {chapter.lessons.reduce((sum, l) => sum + l.questionCount, 0)} câu
                </Link>
              )}
              <ul className="divide-y divide-outline-variant border-y border-outline-variant">
                  {chapter.lessons.map((l, i) => {
                    const row = (
                      <>
                        <span className="md-label-large w-8 shrink-0 text-on-surface-variant">
                          {chapter.number}.{i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="md-title-small block text-on-surface">{l.title}</span>
                          <span className="md-body-small text-on-surface-variant">
                            {l.questionCount} câu{l.draft && " · bản nháp"}
                          </span>
                        </span>
                        {l.locked ? <Lock size={18} className="shrink-0 text-on-surface-variant" aria-label="Đang khoá" /> : done.has(l.id) && <CheckCircle2 size={18} className="shrink-0 text-emerald-600" aria-label="Đã học" />}
                      </>
                    );
                    const rowClass = "flex min-h-14 w-full items-center gap-4 px-2 py-3 text-left hover:bg-surface-container";
                    return (
                      <li key={l.id}>
                        {l.locked ? (
                          <button type="button" onClick={openBuy} disabled={!pass?.forSale} className={rowClass}>
                            {row}
                          </button>
                        ) : (
                          <Link to={`/learn/lessons/${l.id}`} className={rowClass}>
                            {row}
                          </Link>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))
        )}
        </div>
        )}
      </main>
      {buying && pass && <BuyPassDialog code={code} pass={pass} onClose={() => setBuying(false)} onBought={q.reload} />}
      <Footer />
    </div>
  );
}
