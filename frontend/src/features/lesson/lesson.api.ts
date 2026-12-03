import { http } from "@/shared/api/client";

export interface LessonSummary {
  id: number;
  title: string;
  questionCount: number;
  locked: boolean;
  draft: boolean; // chỉ admin thấy bài chưa xuất bản
}

export interface LessonOutline {
  subject: string;
  chapters: { number: number; title: string; practiceCount?: number; practiceLocked?: boolean; lessons: LessonSummary[] }[]; // practice*: máy chủ cũ chưa gửi
}

export interface LessonQuestion {
  id: number;
  imageUrl: string;
  optionCount: number;
  chooseCount: number;
}

export interface Lesson {
  id: number;
  subject: string;
  chapter: number;
  title: string;
  content: string;
  nextId: number | null;
  questions: LessonQuestion[];
}

export interface PracticeExamRef {
  id: string;
  title: string;
  number: number; // số câu trong đề đó
}

export interface ChapterPractice {
  subject: string;
  chapter: number;
  title: string;
  examCount: number;
  questions: { id: number; imageUrl: string; graded: boolean; multiple: boolean; exams: PracticeExamRef[] }[];
}

export const lessonApi = {
  practice: (code: string, chapter: number) => http.get<ChapterPractice>(`/lessons/subjects/${encodeURIComponent(code)}/practice/${chapter}`),
  practiceAnswer: (questionId: number) => http.get<{ answer: string[] }>(`/lessons/practice/${questionId}/answer`).then((r) => r.answer),
  outline: (code: string) => http.get<LessonOutline>(`/lessons/subjects/${encodeURIComponent(code)}`),
  lesson: (id: number) => http.get<Lesson>(`/lessons/${id}`),
  check: (id: number, questionId: number, answers: string[]) => http.post<{ correct: boolean; answer: string[] }>(`/lessons/${id}/questions/${questionId}/check`, { answers }),
};

// Bài đã làm xong, chỉ nhớ trên trình duyệt này
const DONE_KEY = "lesson-done";
export const doneLessons = (): Set<number> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(DONE_KEY) ?? "[]") as number[]);
  } catch {
    return new Set();
  }
};
export const markDone = (id: number) => {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...doneLessons().add(id)]));
  } catch {
    /* trình duyệt chặn lưu: bỏ qua */
  }
};
