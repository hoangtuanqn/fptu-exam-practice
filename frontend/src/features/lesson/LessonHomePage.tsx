"use client";

import { Link } from "@/shared/router";
import { ArrowRight, BookOpen, ListChecks, Target, Timer } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Reveal } from "@/features/plan/pro/Reveal";
import { useViewerApi } from "@/features/auth/useViewerApi";
import { Footer } from "@/shared/layout/Footer";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { buttonClass } from "@/shared/ui/Button";
import { Empty, ErrorBox, Loading } from "@/shared/ui/Feedback";
import { GlossCard } from "@/shared/ui/GlossCard";
import { GOLD_BUTTON, GOLD_GLOSS } from "@/shared/ui/gold";
import { formatCredit, formatDate } from "@/shared/utils/formatters";
import { lessonApi, type LessonSubjects } from "./lesson.api";

const POINTS = [
  { icon: Target, title: "Đề hỏi gì, học cái đó", text: "Kiến thức soạn theo chính câu hỏi trong đề. Không lan man, không nhồi phần thừa." },
  { icon: BookOpen, title: "Thuộc mà vẫn hiểu", text: "Giải thích vì sao, chỉ rõ bẫy hay gặp. Nhớ được lâu vì bạn thật sự hiểu." },
  { icon: ListChecks, title: "Học xong làm ngay", text: "Mỗi phần có luyện đề riêng, biết luôn câu đó từng ra ở đề nào." },
];

// /learn: giới thiệu Bí Kíp FE và các môn đã có bài
export default function LessonHomePage({ initial }: { initial: LessonSubjects }) {
  const { user } = useAuth();
  const q = useViewerApi(() => lessonApi.subjects(), [], initial);

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-10 px-4 py-10">
        <header className="pro-rise relative text-center">
          <div aria-hidden className="pro-glow pointer-events-none absolute left-1/2 top-0 -z-0 h-48 w-80 max-w-full -translate-x-1/2 rounded-full bg-[#ffc61f]/25 blur-3xl" />
          <div className="relative">
          <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] ${GOLD_GLOSS}`}>Bí Kíp FE</span>
          <h1 className="mt-4 text-balance text-4xl font-extrabold tracking-tight text-on-surface sm:text-5xl">
            Học thuộc một cách <span className="bg-gradient-to-r from-[#e89a00] to-[#ff7a1a] bg-clip-text text-transparent">thông minh</span>
          </h1>
          <p className="md-body-large mx-auto mt-3 max-w-xl text-on-surface-variant">
            Đừng cày cả cuốn giáo trình. FEPass gom đúng kiến thức đề thi hỏi, giảng cho bạn hiểu rồi cho làm ngay chính những câu đó.
          </p>
          {q.data && (
            <p className="md-title-small mx-auto mt-5 flex w-fit flex-wrap items-center justify-center gap-2 rounded-full border border-[#ffc61f]/60 bg-[#ffc61f]/10 px-4 py-2 text-on-surface">
              <Timer size={18} className="text-[#e89a00]" /> {formatCredit(q.data.price)} một môn, dùng {q.data.days} ngày. Học thử chương 1 miễn phí.
            </p>
          )}
          <a href="#subjects" className={`pro-cta mt-5 inline-flex h-12 items-center gap-2 rounded-full px-8 font-extrabold ${GOLD_BUTTON}`}>
            Học thử miễn phí <ArrowRight size={18} />
          </a>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-3" aria-label="Bạn nhận được gì">
          {POINTS.map((p, i) => (
            <Reveal key={p.title} delay={i * 120}>
              <GlossCard lift className="h-full p-4">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${GOLD_GLOSS}`}>
                  <p.icon size={20} />
                </span>
                <h2 className="md-title-small mt-3 text-on-surface">{p.title}</h2>
                <p className="md-body-small mt-1 text-on-surface-variant">{p.text}</p>
              </GlossCard>
            </Reveal>
          ))}
        </section>

        <section id="subjects" aria-label="Các môn" className="scroll-mt-20">
          <h2 className="md-title-large mb-3 text-on-surface">Chọn môn của bạn</h2>
          {q.error || (q.stale && q.failed) ? (
            <ErrorBox message={q.failed!} onRetry={q.reload} />
          ) : !q.data ? (
            <Loading />
          ) : q.data.subjects.length === 0 ? (
            <Empty icon={BookOpen} title="Sắp có">
              Bài học đang được soạn, bạn quay lại sau nhé.
            </Empty>
          ) : (
            <ul className={q.stale ? "invisible space-y-3" : "space-y-3"} data-guest-only={!user || undefined}>
              {q.data.subjects.map((s) => (
                <li key={s.code}>
                  <GlossCard lift className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <span className="min-w-0">
                    <span className="md-title-medium block text-on-surface">
                      {s.code}: {s.name}
                    </span>
                    <span className="md-body-small text-on-surface-variant">
                      {s.lessons} phần{s.questions ? ` · ${s.questions} câu đề` : ""}{s.expiresAt && ` · đã mở khoá đến ${formatDate(s.expiresAt)}`}
                    </span>
                  </span>
                  <Link to={`/learn/${s.code.toLowerCase()}`} className={buttonClass({ variant: "tonal", className: "group" })}>
                    {s.expiresAt ? "Học tiếp" : "Học thử"} <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                  </Link>
                  </GlossCard>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
