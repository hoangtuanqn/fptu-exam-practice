import { z } from "zod";

// Hai tệp do công cụ ngoài repo tạo ra: nhóm câu trùng (groups.json) và đáp án AI giải cho nhóm mâu thuẫn (ai-answers.json).
// Tối đa 12 phương án: bảng đổi chữ cái phải vừa cột bank_merge_log.letter_map.
const MAX_OPTIONS = 12;

const member = z.object({
  questionId: z.number().int().positive(),
  imagePath: z.string().min(1).max(255),
  imageMd5: z.string().min(1).max(300), // nội dung ảnh lúc dò nhóm
  order: z.array(z.number().int().min(0)).max(MAX_OPTIONS),
  reason: z.enum(["single", "bytes", "text", "ai"]),
});

const group = z.object({
  key: z.string().min(1).max(40),
  subject: z.string().min(1).max(20),
  canonical: z.number().int().positive(),
  stem: z.string(),
  options: z.array(z.string()).max(MAX_OPTIONS),
  choose: z.number().int().min(0).max(MAX_OPTIONS),
  members: z.array(member).min(1),
});

export const groupsFileSchema = z.object({ version: z.literal(1), groups: z.array(group) });
export const aiAnswersSchema = z.record(z.string(), z.object({ answer: z.string().regex(/^[A-L]( [A-L])*$/), reason: z.string(), source: z.string(), options: z.array(z.string()).max(MAX_OPTIONS) }));

export type BankGroup = z.infer<typeof group>;
export type GroupsFile = z.infer<typeof groupsFileSchema>;
export type AiAnswers = z.infer<typeof aiAnswersSchema>;
