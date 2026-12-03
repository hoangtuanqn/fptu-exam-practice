import { z } from "zod";

const id = z.coerce.number().int().positive();
export const lessonParam = z.object({ id });
export const lessonQuestionParam = z.object({ id, questionId: id });
export const lessonImageParam = z.object({ questionId: id });
export const lessonCheckBody = z.object({ answers: z.array(z.string().regex(/^[A-H]$/)).min(1).max(8) });
export type LessonParam = z.infer<typeof lessonParam>;
export type LessonQuestionParam = z.infer<typeof lessonQuestionParam>;
export type LessonImageParam = z.infer<typeof lessonImageParam>;
export type LessonCheckBody = z.infer<typeof lessonCheckBody>;
