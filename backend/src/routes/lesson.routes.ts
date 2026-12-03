import { Router } from "express";
import { storage } from "../configs/storage";
import { env } from "../configs/env";
import { authenticate, identify } from "../middlewares/auth.middlewares";
import { answerRevealLimiter, makeLimiter } from "../middlewares/rateLimit.middlewares";
import { getValidated, validate } from "../middlewares/validate.middlewares";
import { AppError } from "../rules/error";
import { lessonCheckBody, lessonFigureParam, lessonImageParam, lessonParam, lessonPracticeParam, lessonQuestionParam, type LessonCheckBody, type LessonFigureParam, type LessonImageParam, type LessonParam, type LessonPracticeParam, type LessonQuestionParam } from "../rules/requests/lesson.request";
import { subjectCodeParam, type SubjectCodeParam } from "../rules/requests/subject.request";
import { ResponseClient } from "../rules/response";
import { lessonService } from "../services/lesson.service";
import { isValidExamFileSignature } from "../utils/exam-path";
import { figureKey } from "../utils/lesson";

// "Hiểu Là Giải": danh sách bài công khai; đọc bài và chấm câu phải đăng nhập (quyền Pro kiểm ở service)
const lessonRouter = Router();

const PICTURE_HEADERS = { "Cache-Control": "private, max-age=3600", "Cross-Origin-Resource-Policy": "cross-origin", "X-Content-Type-Options": "nosniff" };

// Hình trong bài: cũng bằng link ký, cấp khi đọc bài
lessonRouter.get("/figures/:code/:file", makeLimiter({ limit: 1500, message: "Bạn xem ảnh quá nhanh." }), validate(lessonFigureParam, "params"), async (req, res) => {
  const { code, file } = getValidated<LessonFigureParam>(res, "params");
  const rel = figureKey(code.toUpperCase(), file);
  if (!isValidExamFileSignature(rel, req.query.e, req.query.s, env.JWT_SECRET)) throw AppError.notFound("Không tìm thấy tệp");
  res.set(PICTURE_HEADERS);
  await storage.send(res, rel, { notFound: "Không tìm thấy tệp" });
});

// Ảnh câu hỏi: quyền nằm ở chữ ký của link do máy chủ cấp cho người được đọc bài
lessonRouter.get("/images/:questionId", makeLimiter({ limit: 1500, message: "Bạn xem ảnh quá nhanh." }), validate(lessonImageParam, "params"), async (req, res) => {
  const { questionId } = getValidated<LessonImageParam>(res, "params");
  const rel = await lessonService.imagePath(questionId);
  if (!rel || !isValidExamFileSignature(rel, req.query.e, req.query.s, env.JWT_SECRET)) throw AppError.notFound("Không tìm thấy tệp");
  res.set(PICTURE_HEADERS);
  await storage.send(res, rel, { notFound: "Không tìm thấy tệp" });
});

lessonRouter.use(makeLimiter({ limit: 120 }));
lessonRouter.get("/subjects/:code", identify, validate(subjectCodeParam, "params"), async (req, res) => {
  const { code } = getValidated<SubjectCodeParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.outline(code, req.user) }));
});
lessonRouter.get("/subjects/:code/practice/:chapter", authenticate, validate(lessonPracticeParam, "params"), async (req, res) => {
  const { code, chapter } = getValidated<LessonPracticeParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.practice(code, chapter, req.user) }));
});
lessonRouter.get("/practice/:questionId/answer", authenticate, answerRevealLimiter, validate(lessonImageParam, "params"), async (req, res) => {
  const { questionId } = getValidated<LessonImageParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.practiceAnswer(questionId, req.user) }));
});
lessonRouter.get("/:id", authenticate, validate(lessonParam, "params"), async (req, res) => {
  const { id } = getValidated<LessonParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.read(id, req.user) }));
});
lessonRouter.post("/:id/questions/:questionId/check", authenticate, answerRevealLimiter, validate(lessonQuestionParam, "params"), validate(lessonCheckBody, "body"), async (req, res) => {
  const { id, questionId } = getValidated<LessonQuestionParam>(res, "params");
  const { answers } = getValidated<LessonCheckBody>(res, "body");
  res.json(new ResponseClient({ data: await lessonService.check(id, questionId, answers, req.user) }));
});

export default lessonRouter;
