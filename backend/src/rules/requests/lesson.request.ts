import { z } from "zod";
import { FIGURE_FILE_RE } from "../../utils/lesson";
import { uuidSchema } from "./admin.request";
import { subjectCodeSchema } from "./subject.request";

export const lessonParam = z.object({ id: uuidSchema });
export const lessonQuestionParam = z.object({ id: uuidSchema, number: z.coerce.number().int().min(1).max(999) });
export const lessonFigureParam = z.object({ code: subjectCodeSchema, file: z.string().regex(FIGURE_FILE_RE, "Tên ảnh không hợp lệ") });
export const lessonPurchaseBody = z.object({ expectedPrice: z.number().int().positive() });
export type LessonPurchaseBody = z.infer<typeof lessonPurchaseBody>;
export type LessonParam = z.infer<typeof lessonParam>;
export type LessonQuestionParam = z.infer<typeof lessonQuestionParam>;
export type LessonFigureParam = z.infer<typeof lessonFigureParam>;
