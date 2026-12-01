import { questionBankRepository } from "../repositories/question-bank.repository";

/** Một câu trong questions.json: đầu vào của công cụ dò câu trùng. */
export interface ExportRow {
  questionId: number;
  threadId: string;
  subject: string;
  number: number;
  imagePath: string;
  examCreatedAt: string;
}

export const questionBankService = {
  async exportRows(): Promise<ExportRow[]> {
    const rows = await questionBankRepository.eligibleQuestions();
    return rows.map((q) => ({ questionId: q.id, threadId: q.exam.threadId, subject: q.exam.subjectCode!.toUpperCase(), number: q.number, imagePath: q.imagePath, examCreatedAt: q.exam.createdAt.toISOString() }));
  },
};
