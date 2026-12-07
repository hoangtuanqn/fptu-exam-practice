"use client";

import { useAuth } from "@/features/auth/AuthContext";
import { Link } from "@/shared/router";
import { BookOpen, Flame, Layers, Play, SquareStack } from "lucide-react";
import { Footer } from "@/shared/layout/Footer";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { useApi } from "@/shared/hooks/useApi";
import { buttonClass } from "@/shared/ui/Button";
import { Card } from "@/shared/ui/Card";
import { Loading } from "@/shared/ui/Feedback";
import type { CatalogPage } from "@/features/exam-store/catalog.api";
import { PublicExamList } from "@/features/exam-store/PublicExamList";
import { lessonApi, type LessonOutline } from "@/features/lesson/lesson.api";
import { subjectApi, type SubjectInfo } from "@/features/subject/subject.api";
import type { PlanInfo } from "@/features/plan/plan.api";
import { vnd } from "@/features/plan/pro/money";
import { usePlanPrices } from "@/features/plan/semesterPromo";

// Trang giới thiệu một môn (SEO): /mon/pro192. Server lấy sẵn thông tin, bài học và danh sách đề nên có trong HTML.
export default function SubjectPage(props: { info: SubjectInfo; hasRow: boolean; lessons: LessonOutline; exams: CatalogPage; initialPlan?: PlanInfo }) {
  const subject = props.info;
  const { user } = useAuth();
  const prices = usePlanPrices(props.initialPlan);
  const info = useApi(() => (props.hasRow ? subjectApi.info(subject.code) : Promise.resolve(props.info)), [subject.code], props.info);
  const lessons = useApi(() => lessonApi.outline(subject.code), [subject.code], props.lessons);
  const d = info.data;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <p className="md-label-large text-primary">Môn {subject.code}</p>
        <h1 className="md-headline-large mt-1 text-on-surface">Đề thi FE {subject.code}: {subject.name}</h1>
        <p className="md-body-large mt-3 text-on-surface-variant">
          Đề thi FE {subject.code} ({subject.name}) có đáp án AI và giải thích từng câu. Luyện đề {subject.code} online, chấm điểm thang 10, biết câu nào hay ra qua các kỳ thi để ôn trước, và chỉ luyện đúng chương bạn còn yếu.
        </p>
        {props.info.exams > 0 && (
          <p className="md-body-medium mt-2 text-on-surface-variant">
            Hiện có {props.info.exams} đề của môn {subject.code}{props.info.chapters.length > 0 ? ` và ${props.info.chapters.length} chương trong syllabus` : ""}. Với đề FE trắc nghiệm, bạn có thể luyện tập xem đúng sai từng câu hoặc thi thử có tính giờ.
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Link to={`/account/exams?tab=subject&subject=${subject.code}`} className={buttonClass({ variant: "primary" })}>
            <Play size={16} /> {d && d.exams > 0 ? `Xem ${d.exams} đề có sẵn` : "Xem đề có sẵn"}
          </Link>
          <Link to={`/flashcard/${subject.code.toLowerCase()}`} className={buttonClass({ variant: "outlined" })}>
            <SquareStack size={16} /> Ôn bằng flashcard
          </Link>
          {!!lessons.data?.chapters.length && (
            <Link to={`/learn/${subject.code.toLowerCase()}`} className={buttonClass({ variant: "tonal" })}>
              <BookOpen size={16} /> Bí Kíp FE
            </Link>
          )}
        </div>

        <section className="mt-10 grid gap-4 sm:grid-cols-3" aria-label="Bạn nhận được gì">
          {[
            { icon: BookOpen, title: "Đề có đáp án", text: "Đề thi FE kèm đáp án AI và giải thích vì sao đúng, vì sao sai." },
            { icon: Flame, title: "Câu hay ra", text: "Những câu lặp lại ở nhiều đề của môn, ôn trước cho hiệu quả." },
            { icon: Layers, title: "Luyện theo chương", text: "Chọn chương còn yếu và chỉ làm các câu thuộc chương đó." },
          ].map((f) => (
            <div key={f.title} className="rounded-m3-md border border-outline-variant p-4">
              <f.icon size={20} className="text-primary" />
              <h2 className="md-title-small mt-2 text-on-surface">{f.title}</h2>
              <p className="md-body-small mt-1 text-on-surface-variant">{f.text}</p>
            </div>
          ))}
        </section>

        <section className="mt-10" aria-label={`Danh sách đề môn ${subject.code}`}>
          <h2 className="md-title-large mb-3 text-on-surface">Các đề thi FE môn {subject.code}</h2>
          {/* Người có token: giấu bản khách (link đăng ký, phí mở) đến khi kiểm tra xong phiên */}
          <div data-guest-only={!user || undefined}>
            <Card>
              <PublicExamList code={subject.code} initial={props.exams} />
            </Card>
          </div>
        </section>

        <section className="mt-10" aria-label="Các chương của môn">
          <h2 className="md-title-large text-on-surface">Các chương của môn {subject.code}</h2>
          {info.loading && !d ? (
            <Loading />
          ) : d && d.chapters.length > 0 ? (
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-on-surface">
              {d.chapters.map((c) => (
                <li key={c.number} className="md-body-medium">
                  {c.title}
                </li>
              ))}
            </ol>
          ) : (
            <p className="md-body-medium mt-2 text-on-surface-variant">Syllabus của môn này chưa có danh sách chương.</p>
          )}
        </section>

        <section className="mt-10 rounded-m3-md bg-surface-container-low p-5">
          <h2 className="md-title-medium text-on-surface">Ôn nhanh trước kỳ thi</h2>
          <p className="md-body-medium mt-1 text-on-surface-variant">
            {prices.pro !== null && prices.sprint !== null ? `Gói Nước rút ${prices.sprintDays} ngày chỉ ${vnd(prices.sprint)} hoặc Pro ${prices.months} tháng ${vnd(prices.pro)}: ` : "Gói Nước rút hoặc Pro: "}
            lấy đề không bị trừ credit, xem đủ câu hay ra, báo cáo điểm yếu theo chủ đề.
          </p>
          <Link to="/pro" className={`${buttonClass({ variant: "primary" })} mt-3`}>
            Xem các gói
          </Link>
        </section>
      </main>
      <Footer />
    </div>
  );
}
