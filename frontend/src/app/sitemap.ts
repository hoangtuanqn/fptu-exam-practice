import type { MetadataRoute } from "next";
import { brand } from "../../brand.config";
import { PUBLIC_PAGES, SUBJECTS, seoFor, subjectPath } from "../../seo.config";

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

// Môn đã có bài học (API chỉ trả bài đã xuất bản cho khách). API lỗi thì bỏ phần này, lần làm mới sau tự có lại.
async function lessonPaths(): Promise<string[]> {
  try {
    const res = await fetch(`${process.env.API_INTERNAL_URL || "http://localhost:8000"}/api/v1/lessons/subjects`, {
      next: { revalidate },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { data: { subjects: { code: string }[] } };
    // Môn không có trong seo.subjects.json thì trang bị noindex, nên không đưa vào sitemap
    return body.data.subjects.map((s) => `/learn/${s.code.toLowerCase()}`).filter((p) => seoFor(p).index);
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!brand.siteUrl) return []; // sitemap chỉ nhận địa chỉ tuyệt đối
  const entry = (path: string, [changeFrequency, priority]: [Freq, number] = ["monthly", 0.5]) => ({
    url: `${brand.siteUrl}${path === "/" ? "" : path}/`,
    changeFrequency,
    priority,
  });
  const pages = Object.keys(PUBLIC_PAGES).filter((p) => PUBLIC_PAGES[p]!.index);
  return [...pages.map((p) => entry(p, HINTS[p])), ...[...SUBJECTS.map((s) => subjectPath(s.code)), ...(await lessonPaths())].map((p) => entry(p))];
}
