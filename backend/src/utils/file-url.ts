import { createHash } from "node:crypto";
import { env } from "../configs/env";
import { attachmentKind } from "./attachment";
import { signExamFile } from "./exam-path";

// Ảnh đề được phục vụ tĩnh tại /api/v1/files (xem app.ts).
// API_URL để trống (dev, cùng origin qua proxy của Vite) thì trả đường dẫn tương đối; khi web và API khác domain thì trả URL đầy đủ.
export const fileUrlOf = (imagePath: string) => `${env.API_URL}/api/v1/files/${imagePath}`;

/** Thứ được ký trong liên kết ảnh câu hỏi: đúng một câu của đúng một đề. */
export const questionImageSubject = (examId: string, number: number) => `question:${examId}:${number}`;

// Ảnh câu hỏi trả cho người dùng: đi qua đường có kiểm quyền, không lộ đường dẫn trong kho (đường /files/exams, /files/bank chỉ còn cho admin).
// ?v= đổi khi thay ảnh để trình duyệt không dùng bản cũ trong cache; route bỏ qua tham số này
export const questionImageUrl = (examId: string, q: { number: number; imagePath: string }) =>
  `${env.API_URL}/api/v1/exams/${examId}/questions/${q.number}/image?v=${createHash("sha1").update(q.imagePath).digest("hex").slice(0, 8)}`;

/** Link mở được mà không cần có đề trong kho, tới hạn `exp`. `bind` (ID người xem) buộc link vào đúng một người. */
export const signedQuestionImageUrl = (examId: string, q: { number: number; imagePath: string }, exp: number, bind?: string) =>
  `${questionImageUrl(examId, q)}&${signExamFile(questionImageSubject(examId, q.number), exp, env.JWT_SECRET, bind)}`;

/** Liên kết xem đáp án một câu không cần có đề trong kho (trang "Câu hay ra"): chỉ phần chữ ký, tới hạn `exp`. */
export const answerSubject = (examId: string, number: number) => `answer:${examId}:${number}`;
export const signedAnswerQuery = (examId: string, number: number, exp: number) => signExamFile(answerSubject(examId, number), exp, env.JWT_SECRET);

// Tệp đính kèm (pdf, zip...) không phục vụ tĩnh mà qua endpoint riêng để đặt Content-Type/Content-Disposition an toàn
export const attachmentUrlOf = (examId: string, attachmentId: number) => `${env.API_URL}/api/v1/exams/${examId}/attachments/${attachmentId}`;

// ?v= đổi khi thay tệp (tên trên đĩa <hex>-<tên> đổi) hoặc đổi tên hiển thị, để trình duyệt không dùng bản cũ trong cache; route bỏ qua tham số này
const attachmentVersion = (a: { name: string; filePath: string }) => createHash("sha1").update(`${a.filePath}\0${a.name}`).digest("hex").slice(0, 8);

/** Thứ được ký trong liên kết tệp đính kèm: đúng một tệp của đúng một đề. */
export const attachmentSubject = (examId: string, attachmentId: number) => `attachment:${examId}:${attachmentId}`;

// Liên kết mở bằng thẻ thường (không gửi được token) nên mang chữ ký có hạn. Hạn làm tròn theo giờ để link không đổi ở mỗi lần gọi
const HOUR_MS = 3_600_000;
const ATTACHMENT_LINK_HOURS = 12;
const attachmentSignature = (examId: string, attachmentId: number) =>
  signExamFile(attachmentSubject(examId, attachmentId), (Math.ceil(Date.now() / HOUR_MS) + ATTACHMENT_LINK_HOURS) * HOUR_MS, env.JWT_SECRET);

// Tệp đính kèm trả cho giao diện: dùng chung cho GET đề và sự kiện socket để hai bên luôn cùng dạng.
// Chỉ trả DTO này trong phản hồi đã kiểm quyền xem đề: ai có link thì tải được tới hết hạn.
export const toAttachmentDto = (examId: string, a: { id: number; name: string; filePath: string; mime: string; sizeBytes: number }) => ({
  id: a.id,
  name: a.name,
  mime: a.mime,
  sizeBytes: a.sizeBytes,
  kind: attachmentKind(a.filePath),
  url: `${attachmentUrlOf(examId, a.id)}?v=${attachmentVersion(a)}&${attachmentSignature(examId, a.id)}`,
});
