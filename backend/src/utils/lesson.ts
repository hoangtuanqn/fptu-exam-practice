import { z } from "zod";
import { lettersOf, normalizeAnswer } from "./exam-answers";
import { isProUser } from "./pro";

export const FREE_LESSON_CHAPTER = 1;
/** Chapter practice takes its questions from this many newest FE exams of the subject. */
export const PRACTICE_EXAM_COUNT = 20;
export const FIGURE_FILE_RE = /^[a-z0-9-]+\.png$/;
export const figureKey = (subjectCode: string, file: string) => `lessons/${subjectCode}/${file}`;

/** Lesson markdown writes a slide picture as `(slide:name.png)`; readers get a link instead. */
export const withFigureUrls = (content: string, url: (file: string) => string) => content.replace(/\(slide:([a-z0-9-]+\.png)\)/g, (_, file: string) => `(${url(file)})`);

const lessonHeader = z.object({
  title: z.string().min(1).max(200),
  chapter: z.number().int().min(0),
  slug: z.string().regex(/^[a-z0-9-]{1,80}$/),
  position: z.number().int().min(1),
  published: z.boolean(),
  questions: z.array(z.object({ key: z.string().length(40), answer: z.string().regex(/^[A-H]( [A-H])*$/) })).min(1),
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

/** Drafts: admin only. Published: chapter 1 for every member, the rest for Pro. */
export const canOpenLesson = (lesson: { chapter: number; published: boolean }, user: unknown) =>
  isAdmin(user) || (lesson.published && (lesson.chapter === FREE_LESSON_CHAPTER || isProUser(user)));

export const sameAnswer = (answer: string, picked: string[]) => {
  const want = normalizeAnswer(answer);
  return want !== "" && want === normalizeAnswer(picked.join(""));
};

export const answerLetters = (answer: string) => lettersOf(normalizeAnswer(answer));
