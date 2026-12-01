import { http } from "@/shared/api/client";
import { PAGE_SIZE } from "@/shared/api/pagination";

// Một câu trong "Câu đã lưu"; ảnh, đáp án và chủ đề luôn là bản mới nhất của đề
export interface SavedQuestion {
  id: number;
  examId: string;
  examTitle: string;
  subjectCode: string | null;
  number: number;
  imageUrl: string | null;
  graded?: boolean; // câu có đáp án: bấm mới tải
  correct?: string[]; // luôn rỗng (máy chủ cũ còn gửi kèm)
  topic?: string | null;
  savedAt: string;
}

export const savedApi = {
  save: (examId: string, questionNumber: number) => http.post<{ saved: boolean }>("/saved-questions", { examId, questionNumber }),
  remove: (examId: string, number: number) => http.delete(`/saved-questions/${examId}/${number}`),
  ofExam: (examId: string) => http.get<number[]>(`/saved-questions/exam/${examId}`),
  list: (page = 1, subject?: string, limit = PAGE_SIZE) => http.list<SavedQuestion>("/saved-questions", { page, limit, subject: subject || undefined }),
};
