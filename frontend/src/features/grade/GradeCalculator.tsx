import { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { errorMessage } from "@/shared/api/errors";
import { useApi } from "@/shared/hooks/useApi";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardHeader } from "@/shared/ui/Card";
import { SubjectCombobox } from "@/features/subject/SubjectCombobox";
import { subjectApi } from "@/features/subject/subject.api";
import { gradeApi, type CalcInputCourse, type CalcResult } from "./grade.api";

// Máy tính điểm tự nhập: điểm gõ vào chỉ nằm trong trình duyệt này (localStorage), không gửi lên để lưu.
// Mỗi lần đổi số, máy chủ tính lại bằng đúng công thức của trang Điểm FAP (chỉ tính, không ghi gì).
interface Row {
  name: string;
  weight: number;
  score: string; // chuỗi gõ tay: "" = chưa có điểm, chấp nhận dấu phẩy
}
interface Course {
  key: string;
  code: string;
  name: string;
  credits: number;
  rows: Row[];
}

const STORE = "fepass.gradecalc.v1";
const fmt = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
const parse = (s: string) => {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 10 ? n : null;
};
const load = (): Course[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "[]") as Course[];
    return Array.isArray(v) ? v.slice(0, 15) : [];
  } catch {
    return [];
  }
};
const toInput = (c: Course): CalcInputCourse => ({ subjectCode: c.code, credits: c.credits, components: c.rows.map((r) => ({ group: r.name, name: r.name, weight: r.weight, score: parse(r.score) })) });

export function GradeCalculator() {
  const subjects = useApi(() => subjectApi.subjects(), []);
  const [courses, setCourses] = useState<Course[]>(load);
  const [pick, setPick] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CalcResult | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(courses));
    } catch {
      /* bỏ qua: chỉ mất tiện lợi khi tải lại trang */
    }
  }, [courses]);

  const payload = useMemo(() => JSON.stringify(courses.map(toInput)), [courses]);
  useEffect(() => {
    if (courses.length === 0) return setResult(null);
    const t = setTimeout(() => {
      gradeApi
        .calc(JSON.parse(payload) as CalcInputCourse[])
        .then((r) => (setResult(r), setError(null)))
        .catch((e) => setError(errorMessage(e, "Chưa tính được điểm")));
    }, 400); // chờ gõ xong rồi mới hỏi máy chủ
    return () => clearTimeout(t);
  }, [payload, courses.length]);

  const add = async (code: string) => {
    setPick(code);
    if (!code || courses.some((c) => c.code === code)) return;
    setAdding(true);
    try {
      const s = await gradeApi.syllabus(code);
      const rows = s.assessments.filter((a) => a.weight).map((a) => ({ name: a.category, weight: a.weight as number, score: "" }));
      setCourses((cs) => [...cs, { key: `${code}-${Date.now()}`, code, name: s.name, credits: s.credits ?? 3, rows }]);
      setError(null);
    } catch (e) {
      setError(errorMessage(e, "Chưa lấy được khung điểm của môn này"));
    } finally {
      setAdding(false);
      setPick("");
    }
  };
  const setScore = (key: string, i: number, score: string) => setCourses((cs) => cs.map((c) => (c.key === key ? { ...c, rows: c.rows.map((r, j) => (j === i ? { ...r, score } : r)) } : c)));
  const setCredits = (key: string, credits: number) => setCourses((cs) => cs.map((c) => (c.key === key ? { ...c, credits } : c)));

  const term = result?.term;
  const tier = term && result ? (result.tiers.find((t) => t.key === (term.tier ?? term.projectedTier))?.label ?? null) : null;
  return (
    <Card>
      <CardHeader title="Tự tính điểm" description="Nhập điểm các cột của từng môn để xem điểm môn và điểm trung bình kỳ. Điểm bạn nhập chỉ lưu trên trình duyệt này, không gửi lên FePass để lưu." />
      <div className="space-y-4 p-5">
        <SubjectCombobox label="Thêm môn" subjects={subjects.error ? [] : (subjects.data ?? undefined)} value={pick} onChange={(c) => void add(c)} />
        {adding && <p className="md-body-small text-on-surface-variant">Đang lấy khung điểm…</p>}
        {error && <p className="rounded-m3-md bg-error-container px-4 py-3 text-sm text-on-error-container">{error}</p>}
        {courses.length === 0 && <p className="md-body-medium text-on-surface-variant">Chọn môn để bắt đầu. Cột điểm lấy theo syllabus của môn.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {courses.map((c) => {
            const r = result?.courses[courses.indexOf(c)];
            const total = c.rows.reduce((n, x) => n + x.weight, 0);
            return (
              <div key={c.key} className="rounded-m3-lg border border-outline-variant bg-surface-container-lowest p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="md-title-small min-w-0 truncate text-on-surface">
                    {c.code} <span className="md-body-medium text-on-surface-variant">· {c.name}</span>
                  </p>
                  <Button variant="text" size="sm" aria-label={`Xoá ${c.code}`} onClick={() => setCourses((cs) => cs.filter((x) => x.key !== c.key))}>
                    <Trash2 size={16} />
                  </Button>
                </div>
                <label className="md-body-small mt-1 flex items-center gap-2 text-on-surface-variant">
                  Số tín chỉ
                  <input type="number" min={0} max={30} value={c.credits} onChange={(e) => setCredits(c.key, Math.max(0, Math.min(30, Math.round(Number(e.target.value) || 0))))} className="w-16 rounded-m3-xs border border-outline bg-transparent px-2 py-1 text-on-surface" />
                </label>
                <table className="mt-2 w-full text-left text-sm">
                  <tbody>
                    {c.rows.map((x, i) => (
                      <tr key={`${x.name}-${i}`} className="border-t border-outline-variant">
                        <td className="py-1 pr-2 text-on-surface">{x.name}</td>
                        <td className="py-1 pr-2 text-on-surface-variant">{fmt(x.weight)}%</td>
                        <td className="py-1">
                          <input
                            inputMode="decimal"
                            aria-label={`Điểm ${x.name}`}
                            placeholder="–"
                            value={x.score}
                            onChange={(e) => setScore(c.key, i, e.target.value)}
                            className={`w-16 rounded-m3-xs border bg-transparent px-2 py-1 text-on-surface ${x.score.trim() !== "" && parse(x.score) === null ? "border-error" : "border-outline"}`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {total !== 100 && <p className="md-body-small mt-1 text-on-surface-variant">Tổng trọng số theo syllabus là {fmt(total)}%, kết quả chỉ để tham khảo.</p>}
                {r && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {r.complete ? (
                      <>
                        <span className="md-title-medium text-on-surface">{r.advice.projected === null ? "–" : fmt(r.advice.projected)}</span>
                        <Badge tone={r.passed ? "success" : "danger"}>{r.passed ? "Qua môn" : "Chưa qua"}</Badge>
                      </>
                    ) : r.advice.neededFinal !== null && r.advice.state === "need" ? (
                      <span className="md-title-small text-primary">
                        Cần ≥ {fmt(r.advice.neededFinal)} điểm {r.advice.final?.group ?? "bài thi cuối kỳ"} để qua môn
                      </span>
                    ) : (
                      <span className="md-body-small text-on-surface-variant">Nhập đủ các cột để ra điểm môn.</span>
                    )}
                    {!r.counted && <Badge tone="neutral">Không tính điểm TB</Badge>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {term && courses.length > 0 && (
          <div className="rounded-m3-lg bg-surface-container px-4 py-3">
            <p className="md-label-medium text-on-surface-variant">Điểm trung bình kỳ (các môn đã nhập đủ điểm)</p>
            <p className="md-display-small text-primary">{term.gpa === null ? "–" : fmt(term.gpa)}</p>
            <p className="md-body-small text-on-surface-variant">
              {term.credits} tín chỉ đã tính{term.studyingCredits > 0 ? `, ${term.studyingCredits} tín chỉ chưa nhập đủ điểm` : ""}.
              {term.failedCount > 0 ? " Có môn chưa qua nên không xét danh hiệu." : term.registeredCredits < (result?.minTermCredits ?? 12) ? ` Cần từ ${result?.minTermCredits ?? 12} tín chỉ trong kỳ mới xét danh hiệu.` : ""}
            </p>
            {tier && term.studyingCredits === 0 && <Badge tone="success">Sinh viên {tier}</Badge>}
          </div>
        )}
        {courses.length > 0 && (
          <Button variant="outlined" size="sm" onClick={() => setCourses([])}>
            <Trash2 size={16} /> Xoá hết
          </Button>
        )}
      </div>
    </Card>
  );
}
