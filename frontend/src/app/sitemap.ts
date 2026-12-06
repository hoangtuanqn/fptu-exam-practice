import type { MetadataRoute } from "next";
import { subjectsWithExams } from "@/features/exam-store/subjectsWithExams";
import type { LessonOutline } from "@/features/lesson/lesson.api";
import { brand } from "../../brand.config";
import { PUBLIC_PAGES, SUBJECTS, subjectPath } from "../../seo.config";

export const revalidate = 300;

type Freq = "weekly" | "monthly" | "yearly";
const HINTS: Record<string, [Freq, number]> = {
  "/": ["weekly", 1],
  "/register": ["monthly", 0.6],
  "/features": ["monthly", 0.6],
  "/kho-de": ["weekly", 0.8],
  "/pro": ["monthly", 0.8],
  "/changelog": ["weekly", 0.4],
  "/dieu-khoan": ["yearly", 0.2],
  "/bao-mat": ["yearly", 0.2],
  "/login": ["monthly", 0.3],
};

// Cùng mã khách với serverGet (shared/api/server.ts): thiếu thì /lessons/subjects trả 401
async function apiGet<T>(path: string): Promise<T> {
  const origin = (process.env.API_INTERNAL_URL || "http://localhost:8000").replace(/\/+$/, "");
  const res = await fetch(`${origin}/api/v1${path}`, { headers: { "X-Guest-Id": "web-server-render-guest" }, next: { revalidate }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`API ${res.status} ${path}`);
  return ((await res.json()) as { data: T }).data;
}

// Cùng mẫu với subjectCodeOr404: mã sai dạng thì trang trả 404
const valid = (list: { code: string }[]) => list.map((s) => s.code.toUpperCase()).filter((code) => /^[A-Z]{2,6}\d{3}[A-Z]?$/.test(code));

// /mon/ chỉ cho môn có đề (đúng các môn mục lục /kho-de/ liên kết tới), thêm trang /learn/ và bài học và các bài học thử.
// API đề lỗi hoặc rỗng thì dùng seo.subjects.json; API bài học lỗi thì bỏ phần đó, lần làm mới sau tự có lại.
async function dataPaths(): Promise<string[]> {
  const [rows, catalog, lessons] = await Promise.all([
    apiGet<{ code: string }[]>("/subjects").catch(() => []),
    apiGet<{ code: string; total: number }[]>("/catalog/subjects").catch(() => []),
    // API chỉ trả bài đã xuất bản cho khách
    apiGet<{ subjects: { code: string }[] }>("/lessons/subjects").then((d) => valid(d.subjects), () => []),
  ]);
  // Trang /learn/<mã> chỉ mở với mã có trong hai danh sách môn (findSubject); trang bài học thì chỉ cần API bài học
  const known = new Set(valid([...rows, ...catalog]));
  const learn = lessons.filter((code) => known.has(code));
  const withExams = catalog.length ? valid(subjectsWithExams(catalog)) : valid(SUBJECTS);
  const free = await Promise.all(
    lessons.map((code) =>
      apiGet<LessonOutline>(`/lessons/subjects/${code}`).then(
        (o) => o.chapters.flatMap((c) => c.lessons.filter((l) => !l.locked).map((l) => `/learn/lessons/${l.id}`)),
        () => [],
      ),
    ),
  );
  return [...withExams.map(subjectPath), ...learn.map((c) => `/learn/${c.toLowerCase()}`), ...free.flat()];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!brand.siteUrl) return []; // sitemap chỉ nhận địa chỉ tuyệt đối
  const entry = (path: string, [changeFrequency, priority]: [Freq, number] = ["monthly", 0.5]) => ({
    url: `${brand.siteUrl}${path === "/" ? "" : path}/`,
    changeFrequency,
    priority,
  });
  const pages = Object.keys(PUBLIC_PAGES).filter((p) => PUBLIC_PAGES[p]!.index);
  const paths = await dataPaths();
  return [...pages.map((p) => entry(p, HINTS[p])), ...paths.map((p) => entry(p))];
}
