// Chỗ ghi DUY NHẤT cho đáp án và chủ đề của câu đã vào kho: sửa câu kho và mọi dòng đề trỏ tới nó trong cùng transaction,
// nên code đọc (đọc dòng của đề) luôn thấy dữ liệu của kho, và quay về bản cũ vẫn đúng.
// Dòng chưa chuyển đổi (nhật ký chưa có applied_at) còn dùng ảnh riêng: đáp án được đổi sang chữ cái trên ảnh đó.
import { prisma } from "../configs/prisma";
import { answerReportRepository } from "../repositories/answer-report.repository";
import { examRepository, type AnswerSource } from "../repositories/exam.repository";
import { questionBankRepository as repo } from "../repositories/question-bank.repository";
import type { Db } from "../repositories/wallet.repository";
import { answerKey, translateAnswer as translate, type LetterMap } from "../utils/question-bank";

const REPORT_CLOSED_NOTE = "Đáp án câu này đã được cập nhật";
// Một câu dùng chung kéo theo nhiều lượt ghi: cả đề (AI giải, admin lưu nhiều câu) cần lâu hơn hạn mặc định 5 giây của Prisma
export const BANK_TX_TIMEOUT_MS = 30_000;

const invert = (map: LetterMap): LetterMap => Object.fromEntries(Object.entries(map).map(([from, to]) => [to, from]));
const unique = (values: string[]) => [...new Set(values)];

type Row = Awaited<ReturnType<typeof repo.examRows>>[number];

/** Bảng đổi chữ từ ảnh của dòng sang ảnh kho; dòng đã chuyển đổi dùng đúng chữ của kho. */
async function lettersOf(db: Db, rows: Row[]) {
  const logs = new Map((await repo.logs(db, rows.map((r) => r.id))).map((l) => [l.examQuestionId, l]));
  return (id: number): LetterMap => {
    const log = logs.get(id);
    return !log || log.appliedAt ? {} : (JSON.parse(log.letterMap) as LetterMap);
  };
}

/** Ghi đáp án mới cho các dòng (gom theo đáp án) và bỏ lời giải của dòng thật sự đổi. */
async function writeRows(db: Db, rows: (Row & { to: string })[]) {
  const changed = rows.filter((r) => r.to !== r.answer);
  for (const to of unique(changed.map((r) => r.to))) await repo.updateRows(db, changed.filter((r) => r.to === to).map((r) => r.id), { answer: to });
  await repo.deleteExplanations(db, changed);
}

export const bankWrite = {
  /**
   * Đặt đáp án cho một câu của đề (admin sửa, duyệt báo cáo). Trả về các đề có câu bị ảnh hưởng.
   * closeReports: đóng (không thưởng) mọi báo cáo còn chờ trên cùng câu kho, dùng khi duyệt một báo cáo.
   */
  async setAnswer(db: Db, { examId, number, answer, closeReports = false }: { examId: string; number: number; answer: string; closeReports?: boolean }): Promise<string[]> {
    const row = await repo.row(db, examId, number);
    if (!row) return [];
    if (row.bankQuestionId === null) {
      await repo.updateRows(db, [row.id], { answer });
      await repo.deleteExplanations(db, [row]);
      await examRepository.promoteAnswered(db, [examId]);
      return [examId];
    }
    const rows = await repo.bankRows(db, [row.bankQuestionId]);
    const mapOf = await lettersOf(db, rows);
    const bankAnswer = translate(answer, mapOf(row.id));
    await repo.update(db, row.bankQuestionId, { answer: bankAnswer, answerSource: "MANUAL", status: "OK" });
    // lời giải viết theo đáp án cũ bị bỏ; dòng không đổi đáp án thì lời giải còn đúng
    await writeRows(db, rows.map((r) => ({ ...r, to: r.id === row.id ? answer : translate(bankAnswer, invert(mapOf(r.id))) })));
    if (closeReports) await answerReportRepository.closePending(db, rows, REPORT_CLOSED_NOTE);
    const examIds = unique(rows.map((r) => r.examId));
    await examRepository.promoteAnswered(db, examIds);
    return examIds;
  },

  /**
   * Đặt đáp án (nguồn AI, đã duyệt) cho một câu kho và mọi dòng đề trỏ tới nó, ghi đè cả đáp án chỉnh tay: dùng khi giải lại cả môn.
   * Lời giải của dòng thật sự đổi đáp án bị bỏ (viết theo đáp án cũ). Trả về các đề bị ảnh hưởng.
   */
  async setBankAnswer(db: Db, bankQuestionId: number, answer: string): Promise<string[]> {
    const rows = await repo.bankRows(db, [bankQuestionId]);
    if (!rows.length) return [];
    const mapOf = await lettersOf(db, rows);
    await repo.update(db, bankQuestionId, { answer, answerSource: "AI", status: "OK" });
    await writeRows(db, rows.map((r) => ({ ...r, to: translate(answer, invert(mapOf(r.id))) })));
    const examIds = unique(rows.map((r) => r.examId));
    await examRepository.promoteAnswered(db, examIds);
    return examIds;
  },

  /**
   * Đáp án AI giải cả một đề (answers[i] là câu i + 1, rỗng = không giải được). Câu kho chưa có đáp án, hoặc đáp án AI mà
   * chỉ đề này dùng, thì nhận đáp án mới; câu dùng chung hay sửa tay giữ nguyên, AI khác ý thì chờ admin duyệt.
   * Câu đang chờ duyệt: mỗi đề giữ đáp án riêng, nên đề này nhận đáp án AI vừa giải và không ghi sang đề khác.
   */
  async applyAiAnswers(db: Db, examId: string, answers: string[], references: number[] = []) {
    await this.unlinkExam(db, examId, references);
    const mine = await repo.examRows(db, examId);
    const aiOf = (r: Row) => (r.number <= answers.length ? answers[r.number - 1]! : null);
    const examIds = new Set([examId]);
    let proposals = 0;

    await writeRows(db, mine.filter((r) => r.bankQuestionId === null && aiOf(r) !== null).map((r) => ({ ...r, to: aiOf(r)! })));
    for (const bankId of new Set(mine.flatMap((r) => r.bankQuestionId ?? []))) {
      const bank = (await repo.findById(db, bankId))!;
      const rows = await repo.bankRows(db, [bankId]);
      const mapOf = await lettersOf(db, rows);
      const own = rows.filter((r) => r.examId === examId);
      const solved = own.filter((r) => aiOf(r)).map((r) => translate(aiOf(r)!, mapOf(r.id)));
      const alone = rows.length === own.length;
      const open = bank.status !== "OK";
      const unanswered = !open && !bank.answer && bank.answerSource !== "MANUAL"; // admin đã xoá đáp án thì không điền lại
      const asSolved = own.filter((r) => aiOf(r) !== null).map((r) => ({ ...r, to: aiOf(r)! }));
      if (unanswered || (bank.answerSource === "AI" && alone)) {
        if (!solved[0]) {
          if (unanswered) await writeRows(db, asSolved); // đề không giữ đáp án tạm
          continue; // AI không giải được: giữ như đang có
        }
        await repo.update(db, bankId, { answer: solved[0], answerSource: "AI" });
        await writeRows(db, rows.map((r) => ({ ...r, to: translate(solved[0]!, invert(mapOf(r.id))) })));
        for (const r of rows) examIds.add(r.examId);
        continue;
      }
      // Đáp án của kho được giữ
      await writeRows(db, open ? asSolved : own.map((r) => ({ ...r, to: translate(bank.answer, invert(mapOf(r.id))) })));
      if (solved.some((a) => answerKey(a) !== answerKey(bank.answer))) {
        await repo.update(db, bankId, { status: "NEEDS_REVIEW" });
        proposals++;
      }
    }
    return { proposals, examIds: [...examIds] };
  },

  /** Ghi kết quả giải cả đề trong một transaction: đáp án qua kho, rồi cờ tài liệu, nguồn đáp án và báo cáo của đề. */
  saveSolved(examId: string, answers: string[], source: AnswerSource, report: string | null, references: number[] = []) {
    return prisma.$transaction(async (tx) => {
      const result = await this.applyAiAnswers(tx, examId, answers, references);
      await examRepository.finishSolve(tx, examId, source, report, references);
      return result;
    }, { timeout: BANK_TX_TIMEOUT_MS });
  },

  /** Gắn một chủ đề cho các câu của đề; câu đã vào kho thì mọi đề dùng câu đó nhận cùng chủ đề. */
  async setTopic(db: Db, { examId, numbers, topic }: { examId: string; numbers: number[]; topic: string }): Promise<string[]> {
    const rows = await repo.rowsByNumbers(db, examId, numbers);
    const bankIds = [...new Set(rows.flatMap((r) => r.bankQuestionId ?? []))];
    const alone = rows.filter((r) => r.bankQuestionId === null).map((r) => r.id);
    if (alone.length) await repo.updateRows(db, alone, { topic });
    if (!bankIds.length) return rows.length ? [examId] : [];
    await repo.setBankTopic(db, bankIds, topic);
    const shared = await repo.bankRows(db, bankIds);
    await repo.updateRows(db, shared.map((r) => r.id), { topic });
    return unique([examId, ...shared.map((r) => r.examId)]);
  },

  /** Tách câu của đề khỏi kho; dòng giữ ảnh, đáp án, chủ đề đang có. */
  async unlink(db: Db, questionIds: number[]) {
    if (questionIds.length) await repo.unlink(db, questionIds);
  },

  /** Tách theo số câu (đánh dấu tài liệu tham khảo); không truyền numbers = cả đề (đổi môn). */
  async unlinkExam(db: Db, examId: string, numbers?: number[]) {
    await this.unlink(db, (await repo.linkedRows(db, examId, numbers)).map((r) => r.id));
  },
};
