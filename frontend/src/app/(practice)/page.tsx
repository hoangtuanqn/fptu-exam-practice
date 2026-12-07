import type { Metadata } from "next";
import { connection } from "next/server";
import type { CatalogPage } from "@/features/exam-store/catalog.api";
import { findSubject, serverGet } from "@/shared/api/server";
import { FaqJsonLd } from "@/features/landing/FaqJsonLd";
import { SiteJsonLd } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";
import { subjectPath, subjectSeo } from "../../../seo.config";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// "/?subject=HSF302": môn có thật thì server dựng sẵn nội dung của môn và trỏ canonical về /mon/hsf302/ (một trang chính cho mỗi môn).
// Mã sai hoặc API lỗi thì như "/" thường, không báo lỗi.
async function loadSubject({ searchParams }: Props) {
  const raw = (await searchParams).subject;
  if (typeof raw !== "string") return null;
  await connection();
  try {
    return await findSubject(raw);
  } catch {
    return null;
  }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const subject = await loadSubject(props);
  return subject ? pageMetadata(subjectPath(subject.code), subjectSeo(subject)) : pageMetadata("/");
}

// Giao diện do layout của nhóm (practice) vẽ; trang chủ chỉ thêm dữ liệu có cấu trúc và, khi chọn môn, phần chữ cho trình thu thập
export default async function Page(props: Props) {
  const subject = await loadSubject(props);
  const exams = subject && (await serverGet<CatalogPage>(`/catalog/exams?subject=${subject.code}&page=1`).catch(() => null));
  return (
    <>
      <SiteJsonLd />
      <FaqJsonLd />
      {subject && (
        <section className="sr-only" aria-label={`Đề thi FE môn ${subject.code}`}>
          <h2>
            Đề thi FE {subject.code}: {subject.name}
          </h2>
          <p>{subjectSeo(subject).description}</p>
          {exams && (
            <ul>
              {exams.items
                .filter((e) => e.examId)
                .map((e) => (
                  <li key={e.examId}>
                    {e.title}
                    {e.term ? `, kỳ ${e.term}` : ""}
                    {e.questions ? `, ${e.questions} câu` : ""}
                  </li>
                ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
