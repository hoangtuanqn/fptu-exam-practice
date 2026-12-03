import { http } from "@/shared/api/client";

export interface LessonSummary {
  id: string;
  title: string;
  questionCount: number;
  locked: boolean;
  draft: boolean; // chỉ admin thấy bài chưa xuất bản
}

export interface LessonOutline {
  subject: string;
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
  questions: { number: number; imageUrl: string; graded: boolean; multiple: boolean; exams: PracticeExamRef[] }[];
}

export const lessonApi = {
  outline: (code: string) => http.get<LessonOutline>(`/lessons/subjects/${encodeURIComponent(code)}`),
  lesson: (id: string) => http.get<Lesson>(`/lessons/${encodeURIComponent(id)}`),
  practice: (id: string) => http.get<LessonPractice>(`/lessons/${encodeURIComponent(id)}/practice`),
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

/** Khoá theo số thứ tự của câu trong Phần, không theo vị trí hiển thị (thứ tự đổi khi có đề mới) */
export interface PracticeProgress {
  answers: Record<number, string[]>; // chỉ những câu đã chốt
  correct: Record<number, boolean>; // đúng/sai của câu được chấm
  shown: number; // số câu đã đưa ra
}
const progressKey = (id: string) => `lesson-practice:${id}`;
export const loadProgress = (id: string) => read<PracticeProgress>(progressKey(id), { answers: {}, correct: {}, shown: 0 });
export const saveProgress = (id: string, progress: PracticeProgress) => write(progressKey(id), progress);
