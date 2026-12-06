import { useMemo } from "react";
import { CompactSubjectPicker } from "@/features/subject/CompactSubjectPicker";
import { SubjectCard } from "@/features/subject/SubjectCard";
import { SubjectPicker } from "@/features/subject/SubjectPicker";
import { useStaticSearchParams } from "@/shared/router";
import type { CatalogSubject } from "./catalog.api";
import { featuredSubjects } from "./featuredSubjects";
import { PublicExamList } from "./PublicExamList";

export interface SubjectsQuery {
  data: CatalogSubject[] | null | undefined;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

// Chọn môn rồi xem danh sách đề của môn đó, dành cho khách (Kho đề công khai và tab "Chọn đề" ở trang chủ).
// Môn đang chọn nằm trên địa chỉ trang (?subject=PRO192). Danh sách môn do nơi dùng tải, để dùng luôn cho số liệu tổng.
export function PublicSubjectBrowser({ subjects, compact = false }: { subjects: SubjectsQuery; compact?: boolean }) {
  const [params, setParams] = useStaticSearchParams();
  const code = (params.get("subject") ?? "").toUpperCase();
  const setSubject = (subject: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (subject) next.set("subject", subject);
        else next.delete("subject");
        return next;
      },
      { replace: true },
    );
  const list = useMemo(() => subjects.data?.map((s) => ({ code: s.code, name: s.name, badge: `${s.total} đề` })), [subjects.data]);

  if (code)
    return (
      <SubjectCard title={`Môn ${code}`} onBack={() => setSubject("")}>
        <PublicExamList code={code} />
      </SubjectCard>
    );
  if (compact)
    return (
      <CompactSubjectPicker
        link
        subjects={list}
        loading={subjects.loading}
        error={subjects.error}
        onRetry={subjects.reload}
        onPick={setSubject}
        quick={featuredSubjects(subjects.data)}
        allHref="/kho-de"
      />
    );
  return (
    <SubjectPicker
      subjects={list}
      loading={subjects.loading}
      error={subjects.error}
      onRetry={subjects.reload}
      onPick={setSubject}
      emptyHint="Thử mã môn khác."
    />
  );
}
