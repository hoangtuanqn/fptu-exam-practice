import { z } from "zod";
import { lettersOf, normalizeAnswer } from "./exam-answers";

export const FREE_LESSON_CHAPTER = 1;
/** Lesson pass of one subject (1 credit = 1 VND). */
export const LESSON_PASS = { price: 69_000, days: 180 } as const;
/** Lesson practice lists, per question, the exams among this many newest FE exams of the subject. */
export const PRACTICE_EXAM_COUNT = 20;
export const FIGURE_FILE_RE = /^[a-z0-9-]+\.webp$/;
export const figureKey = (subjectCode: string, file: string) => `lessons/${subjectCode}/${file}`;

/** Lesson markdown writes a slide picture as `(slide:name.webp)`; readers get a link instead. */
export const withFigureUrls = (content: string, url: (file: string) => string) => content.replace(/\(slide:([a-z0-9-]+.webp)\)/g, (_, file: string) => `(${url(file)})`);

const lessonHeader = z.object({
  title: z.string().min(1).max(200),
  chapter: z.number().int().min(0),
  slug: z.string().regex(/^[a-z0-9-]{1,80}$/),
  position: z.number().int().min(1),
  published: z.boolean(),
  questions: z.array(z.object({ key: z.string().length(40), answer: z.string().regex(/^([A-H]( [A-H])*)?$/) })).min(1),
});

/** Lesson file: a JSON header between two `---` lines, then the markdown. */
export function parseLessonFile(text: string) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text.replace(/^\uFEFF/, ""));
  if (!m) throw new Error("Lesson file needs a JSON header between --- lines");
  const content = m[2]!.trim();
  if (!content) throw new Error("Lesson file has no content");
  return { ...lessonHeader.parse(JSON.parse(m[1]!)), content };
}

export const isAdmin = (user: unknown) => (user as { role?: string } | undefined)?.role === "ADMIN";

/** Drafts: admin only. Published: chapter 1 for every member, the rest with a pass of the subject. */
export const canOpenLesson = (lesson: { chapter: number; published: boolean }, user: unknown, hasPass: boolean) =>
  isAdmin(user) || (lesson.published && (lesson.chapter === FREE_LESSON_CHAPTER || hasPass));

/** Buying while the pass is still active adds to its end date. */
export const passExpiry = (current: Date | null | undefined, now = new Date()) =>
  new Date(Math.max(current?.getTime() ?? 0, now.getTime()) + LESSON_PASS.days * 86_400_000);

export const answerLetters = (answer: string) => lettersOf(normalizeAnswer(answer));
