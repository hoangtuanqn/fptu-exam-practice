// Giải lại đáp án của cả một môn bằng model ngoài (agent chạy ngoài app): xuất câu kho, nhận kết quả, ghi qua question-bank-write.service.
import path from "node:path";
import { storageDir } from "../configs/env";
import { prisma } from "../configs/prisma";
import { questionBankRepository as repo } from "../repositories/question-bank.repository";
import { answerKey } from "../utils/question-bank";
import { BANK_TX_TIMEOUT_MS, bankWrite } from "./question-bank-write.service";

/** Một câu gửi cho người giải. Đáp án hiện có KHÔNG đi kèm để người giải không bị dẫn. */
export interface SolveItem {
  id: number;
  subject: string;
  picture: string; // đường dẫn tuyệt đối tới ảnh câu hỏi
  stem: string;
  options: string[];
  choose: number; // số đáp án cần chọn (0 = chưa biết)
}

/** Kết quả của người giải cho một câu. confident = false: không ghi, chuyển sang danh sách chờ kiểm tra. */
export interface Solved {
  answer: string; // "A" hoặc "A C"
  confident: boolean;
  docs?: boolean; // false: the course documents do not cover it, so the answer is general knowledge and stays unconfirmed
  reason: string;
}

export interface SolveReport {
  total: number;
  written: number; // đáp án đổi và đã ghi (không phải chạy thử)
  same: number; // trùng đáp án đang có
  different: number; // khác đáp án đang có (đã ghi nếu không phải chạy thử)
  changed: { id: number; from: string; fromSource: string; to: string; reason: string }[]; // every answer that differs from the stored one
  review: { id: number; current: string; currentSource: string; proposed: string; why: string; reason: string }[];
  byCurrentSource: Record<string, { same: number; different: number; review: number }>;
}

const LETTERS = /^[A-L]( [A-L])*$/;
const optionsOf = (value: unknown) => (Array.isArray(value) ? (value as string[]) : []);

export const questionBankSolveService = {
  async exportSubject(subject: string): Promise<SolveItem[]> {
    const rows = await repo.bySubject(prisma, subject.toUpperCase());
    return rows.map((q) => ({
      id: q.id,
      subject: q.subjectCode,
      picture: path.join(storageDir, q.imagePath).replaceAll("\\", "/"),
      stem: q.stem,
      options: optionsOf(q.options),
      choose: q.chooseCount,
    }));
  },

  /** Ghi kết quả: câu chắc chắn và hợp lệ thì ghi đè đáp án; còn lại vào danh sách chờ kiểm tra. dryRun: chỉ đếm. */
  async applySolved(results: Record<string, Solved>, { dryRun }: { dryRun: boolean }): Promise<SolveReport> {
    const report: SolveReport = { total: 0, written: 0, same: 0, different: 0, changed: [], review: [], byCurrentSource: {} };
    const rows = new Map((await prisma.bankQuestion.findMany({ where: { id: { in: Object.keys(results).map(Number) } }, select: { id: true, answer: true, answerSource: true, options: true, chooseCount: true } })).map((q) => [q.id, q]));
    for (const [key, r] of Object.entries(results)) {
      const q = rows.get(Number(key));
      if (!q) continue;
      report.total++;
      const bucket = (report.byCurrentSource[q.answerSource] ??= { same: 0, different: 0, review: 0 });
      const letters = r.answer.trim().split(/\s+/).filter(Boolean);
      const options = optionsOf(q.options).length;
      const why = !r.confident || r.docs === false ? "unsure" : !LETTERS.test(r.answer.trim()) ? "bad-letters" : options && letters.some((l) => l.charCodeAt(0) - 64 > options) ? "letter-out-of-range" : q.chooseCount && letters.length !== q.chooseCount ? "wrong-count" : "";
      if (why) {
        bucket.review++;
        report.review.push({ id: q.id, current: q.answer, currentSource: q.answerSource, proposed: r.answer, why, reason: r.reason });
        continue;
      }
      const answer = [...new Set(letters)].sort().join(" ");
      if (answerKey(answer) === answerKey(q.answer)) {
        report.same++;
        bucket.same++;
        continue;
      }
      report.different++;
      report.changed.push({ id: q.id, from: q.answer, fromSource: q.answerSource, to: answer, reason: r.reason });
      bucket.different++;
      if (dryRun) continue;
      await prisma.$transaction((tx) => bankWrite.setBankAnswer(tx, q.id, answer), { timeout: BANK_TX_TIMEOUT_MS });
      report.written++;
    }
    return report;
  },
};
