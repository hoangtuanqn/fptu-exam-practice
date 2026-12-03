import { z } from "zod";
import { FIGURE_FILE_RE } from "../../utils/lesson";
import { subjectCodeSchema } from "./subject.request";

const id = z.coerce.number().int().positive();
export const lessonParam = z.object({ id });
export const lessonQuestionParam = z.object({ id, questionId: id });
export const lessonImageParam = z.object({ questionId: id });
export const lessonFigureParam = z.object({ code: subjectCodeSchema, file: z.string().regex(FIGURE_FILE_RE, "Tên ảnh không hợp lệ") });
export type LessonFigureParam = z.infer<typeof lessonFigureParam>;
export const lessonPracticeParam = z.object({ code: subjectCodeSchema, chapter: z.coerce.number().int().min(0).max(99) });
export type LessonPracticeParam = z.infer<typeof lessonPracticeParam>;
export const lessonCheckBody = z.object({ answers: z.array(z.string().regex(/^[A-H]$/)).min(1).max(8) });
export type LessonParam = z.infer<typeof lessonParam>;
export type LessonQuestionParam = z.infer<typeof lessonQuestionParam>;
export type LessonImageParam = z.infer<typeof lessonImageParam>;
export type LessonCheckBody = z.infer<typeof lessonCheckBody>;
