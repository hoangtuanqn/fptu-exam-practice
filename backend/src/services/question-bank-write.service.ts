// Chỗ ghi DUY NHẤT cho đáp án và chủ đề của câu đã vào kho: sửa câu kho và mọi dòng đề trỏ tới nó trong cùng transaction,
// nên code đọc (đọc dòng của đề) luôn thấy dữ liệu của kho, và quay về bản cũ vẫn đúng.
// Dòng chưa chuyển đổi (nhật ký chưa có applied_at) còn dùng ảnh riêng: đáp án được đổi sang chữ cái trên ảnh đó.
import { answerReportRepository } from "../repositories/answer-report.repository";
import { questionBankRepository as repo } from "../repositories/question-bank.repository";
import type { Db } from "../repositories/wallet.repository";
import { mapAnswer, type LetterMap } from "../utils/question-bank";

const REPORT_CLOSED_NOTE = "Đáp án câu này đã được cập nhật";

const invert = (map: LetterMap): LetterMap => Object.fromEntries(Object.entries(map).map(([from, to]) => [to, from]));
/** Đổi chữ cái; đáp án không đặt được lên bảng đổi chữ (gõ chữ ngoài phương án) thì giữ nguyên văn. */
const translate = (answer: string, map: LetterMap) => {
  try {
    return mapAnswer(answer, map);
  } catch {
    return answer;
  }
};
const unique = (values: string[]) => [...new Set(values)];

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
      return [examId];
    }
    const rows = await repo.bankRows(db, [row.bankQuestionId]);
    const logs = new Map((await repo.logs(db, rows.map((r) => r.id))).map((l) => [l.examQuestionId, l]));
    const mapOf = (id: number): LetterMap => {
      const log = logs.get(id);
      return !log || log.appliedAt ? {} : (JSON.parse(log.letterMap) as LetterMap);
    };
    const bankAnswer = translate(answer, mapOf(row.id));
    const next = rows.map((r) => ({ ...r, to: r.id === row.id ? answer : translate(bankAnswer, invert(mapOf(r.id))) }));
    const changed = next.filter((r) => r.to !== r.answer);
    for (const to of unique(changed.map((r) => r.to))) await repo.updateRows(db, changed.filter((r) => r.to === to).map((r) => r.id), { answer: to });
    await repo.update(db, row.bankQuestionId, { answer: bankAnswer, answerSource: "MANUAL", status: "OK" });
    await repo.deleteExplanations(db, changed); // lời giải viết theo đáp án cũ; dòng không đổi đáp án thì lời giải còn đúng
    if (closeReports) await answerReportRepository.closePending(db, rows, REPORT_CLOSED_NOTE);
    return unique(rows.map((r) => r.examId));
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
