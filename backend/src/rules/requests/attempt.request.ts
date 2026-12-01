import { z } from "zod";
import { paginationQuery } from "../../utils/pagination";
import { violations } from "./violation.request";
import { uuidSchema } from "./admin.request";

const option = z.string().regex(/^[A-Z]$/, "Đáp án không hợp lệ");

// { "1": ["A"], "2": ["A","C"] }: số câu -> các đáp án đã chọn
const answers = z
  .record(z.string().regex(/^\d{1,4}$/), z.array(option).max(8))
  .refine((v) => Object.keys(v).length <= 500, "Quá nhiều câu");

export const submitAttemptBody = z.object({
  mode: z.enum(["PRACTICE", "EXAM"]),
  durationSec: z.number().int().min(0).max(24 * 3600),
  answers,
  only: z.array(z.number().int().min(1).max(9999)).max(500).optional(), // bộ đề theo chương: chỉ chấm các câu này
  flagged: z.array(z.number().int().min(1).max(9999)).max(500).optional(), // các câu đã đánh dấu phân vân
  violations: violations.optional(),
});

// Chấm thử không lưu lịch sử (khách, xem lại lượt đang làm)
export const gradeBody = submitAttemptBody.pick({ answers: true, only: true });
export const attemptQuestionParam = z.object({ id: uuidSchema, number: z.coerce.number().int().min(1).max(9999) });
export type GradeBody = z.infer<typeof gradeBody>;
export type AttemptQuestionParam = z.infer<typeof attemptQuestionParam>;

export const listAttemptsQuery = paginationQuery.extend({
  examId: uuidSchema.optional(),
});

export const attemptSummaryQuery = z.object({ examId: uuidSchema });

export type SubmitAttemptBody = z.infer<typeof submitAttemptBody>;
export type AttemptSummaryQuery = z.infer<typeof attemptSummaryQuery>;
export type ListAttemptsQuery = z.infer<typeof listAttemptsQuery>;
