// Một câu hỏi trong gói chép đề (sync-exams): không mang theo id của database nguồn (id câu, id đề, liên kết kho câu hỏi),
// vì ở database đích chúng không tồn tại hoặc trỏ vào dòng khác. imageHash (Bytes) đi dạng base64.
export function bundleQuestion<T extends { id?: number; bankQuestionId?: number | null; imageHash: Uint8Array | null }>({ id, bankQuestionId, imageHash, ...q }: T) {
  return { ...q, imageHash: imageHash ? Buffer.from(imageHash).toString("base64") : null };
}

/** Câu đọc từ gói (kể cả gói cũ còn id) thành dữ liệu tạo mới. */
export const questionFromBundle = (q: any) => ({ ...q, id: undefined, examId: undefined, bankQuestionId: undefined, imageHash: q.imageHash ? Buffer.from(q.imageHash, "base64") : null });
