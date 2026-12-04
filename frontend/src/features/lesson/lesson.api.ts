import { http } from "@/shared/api/client";

export interface LessonSummary {
  id: string;
  title: string;
  questionCount: number;
  locked: boolean;
  draft: boolean; // chỉ admin thấy bài chưa xuất bản
}

export interface LessonPass {
  price: number;
  days: number;
  expiresAt: string | null; // đang còn hạn
  forSale: boolean;
}

export interface LessonSubjects {
  price: number;
  days: number;
  subjects: { code: string; name: string; lessons: number; questions?: number; expiresAt: string | null }[];
}

export interface LessonOutline {
  subject: string;
  pass?: LessonPass; // máy chủ cũ không trả
  chapters: { number: number; title: string; lessons: LessonSummary[] }[];
}

export interface Lesson {
  id: string;
  subject: string;
  chapter: number;
  title: string;
  content: string;
  questionCount: number;
  nextId: string | null;
}

export interface PracticeExamRef {
  id: string;
  title: string;
  number: number; // số câu trong đề đó
}

export interface LessonPractice {
  id: string;
  subject: string;
  title: string;
  examCount: number;
  nextId: string | null;
  questions: { lessonId: string; number: number; imageUrl: string; graded: boolean; multiple: boolean; exams: PracticeExamRef[] }[];
}

export const lessonApi = {
  subjects: () => http.get<LessonSubjects>("/lessons/subjects"),
  purchase: (code: string, expectedPrice: number) => http.post<{ expiresAt: string; balanceAfter: number }>(`/lessons/subjects/${encodeURIComponent(code)}/purchase`, { expectedPrice }),
  outline: (code: string) => http.get<LessonOutline>(`/lessons/subjects/${encodeURIComponent(code)}`),
  lesson: (id: string) => http.get<Lesson>(`/lessons/${encodeURIComponent(id)}`),
  practice: (id: string) => http.get<LessonPractice>(`/lessons/${encodeURIComponent(id)}/practice`),
  chapterPractice: (id: string) => http.get<LessonPractice>(`/lessons/${encodeURIComponent(id)}/chapter-practice`),
  answer: (id: string, number: number) => http.get<{ answer: string[] }>(`/lessons/${encodeURIComponent(id)}/questions/${number}/answer`).then((r) => r.answer),
};

// Tiến độ chỉ nhớ trên trình duyệt này
const read = <T>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* trình duyệt chặn lưu: bỏ qua */
  }
};

const DONE_KEY = "lesson-done";
export const doneLessons = () => new Set(read<string[]>(DONE_KEY, []));
export const markDone = (id: string) => write(DONE_KEY, [...doneLessons().add(id)]);

/** Khoá "id bài:số câu", không theo vị trí hiển thị (thứ tự đổi khi có đề mới) */
export type PracticeAnswers = Record<string, string[]>; // chỉ những câu đã chốt
export const questionKey = (q: { lessonId: string; number: number }) => `${q.lessonId}:${q.number}`;
const progressKey = (scope: string) => `lesson-practice:${scope}`;
export const loadAnswers = (scope: string) => read<{ answers?: PracticeAnswers }>(progressKey(scope), {}).answers ?? {};
export const saveAnswers = (scope: string, answers: PracticeAnswers) => write(progressKey(scope), { answers });
