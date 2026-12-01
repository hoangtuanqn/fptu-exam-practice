import { letterMapOf, type LetterMap } from "../../src/utils/question-bank";

// Một câu hỏi trong gói chép đề (sync-exams): không mang theo id của database nguồn (id câu, id đề, liên kết kho câu hỏi),
// vì ở database đích chúng không tồn tại hoặc trỏ vào dòng khác. imageHash (Bytes) đi dạng base64.
export function bundleQuestion<T extends { id?: number; bankQuestionId?: number | null; imageHash: Uint8Array | null }>({ id, bankQuestionId, imageHash, ...q }: T) {
  return { ...q, imageHash: imageHash ? Buffer.from(imageHash).toString("base64") : null };
}

/** Câu đọc từ gói (kể cả gói cũ còn id) thành dữ liệu tạo mới. */
export const questionFromBundle = (q: any) => ({ ...q, id: undefined, examId: undefined, bankQuestionId: undefined, bank: undefined, imageHash: q.imageHash ? Buffer.from(q.imageHash, "base64") : null });

/** Câu kho trong gói: nhận ra bằng (subjectCode, matchKey), không bằng id. */
export function bundleBank<T extends { id: number; imageHash: Uint8Array | null; createdAt: Date; updatedAt: Date }>({ id, createdAt, updatedAt, imageHash, ...bank }: T) {
  return { ...bank, imageHash: imageHash ? Buffer.from(imageHash).toString("base64") : null };
}

/**
 * Bảng đổi chữ của một dòng đối với câu kho ở đích. Đích xếp phương án khác nguồn thì ghép theo chữ của phương án;
 * không ghép được thì null (không nối, lượt dò sau làm tiếp). `rowMap` null = dòng đang dùng ảnh kho của nguồn.
 */
export function relinkMap(rowMap: LetterMap | null, sourceOptions: string[], targetOptions: string[]): LetterMap | null {
  let move: LetterMap;
  try {
    if (sourceOptions.length !== targetOptions.length) return null;
    move = letterMapOf(sourceOptions.map((option) => targetOptions.indexOf(option)));
  } catch {
    return null;
  }
  const base = rowMap ?? Object.fromEntries(Object.keys(move).map((l) => [l, l]));
  return Object.fromEntries(Object.entries(base).map(([from, to]) => [from, move[to] ?? to]));
}
