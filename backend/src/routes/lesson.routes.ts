import { Router } from "express";
import { storage } from "../configs/storage";
import { env } from "../configs/env";
import { authenticate, identify } from "../middlewares/auth.middlewares";
import { answerRevealLimiter, makeLimiter } from "../middlewares/rateLimit.middlewares";
import { getValidated, validate } from "../middlewares/validate.middlewares";
import { AppError } from "../rules/error";
import { lessonFigureParam, lessonParam, lessonPurchaseBody, lessonQuestionParam, type LessonFigureParam, type LessonParam, type LessonPurchaseBody, type LessonQuestionParam } from "../rules/requests/lesson.request";
import { subjectCodeParam, type SubjectCodeParam } from "../rules/requests/subject.request";
import { ResponseClient } from "../rules/response";
import { lessonService } from "../services/lesson.service";
import { isValidExamFileSignature } from "../utils/exam-path";
import { figureKey } from "../utils/lesson";

// "Bí Kíp FE": danh sách bài và bài chương học thử công khai; bài khác, luyện câu và đáp án phải đăng nhập (quyền mua theo môn kiểm ở service)
const lessonRouter = Router();

const PICTURE_HEADERS = { "Cache-Control": "private, max-age=3600", "Cross-Origin-Resource-Policy": "cross-origin", "X-Content-Type-Options": "nosniff" };
const pictureLimiter = makeLimiter({ limit: 1500, message: "Bạn xem ảnh quá nhanh." });

// Ảnh: quyền nằm ở chữ ký của link, máy chủ chỉ cấp cho người được đọc bài
lessonRouter.get("/figures/:code/:file", pictureLimiter, validate(lessonFigureParam, "params"), async (req, res) => {
  const { code, file } = getValidated<LessonFigureParam>(res, "params");
  const rel = figureKey(code.toUpperCase(), file);
  if (!isValidExamFileSignature(rel, req.query.e, req.query.s, env.JWT_SECRET)) throw AppError.notFound("Không tìm thấy tệp");
  res.set(PICTURE_HEADERS);
  await storage.send(res, rel, { notFound: "Không tìm thấy tệp" });
});

lessonRouter.get("/:id/questions/:number/image", pictureLimiter, validate(lessonQuestionParam, "params"), async (req, res) => {
  const { id, number } = getValidated<LessonQuestionParam>(res, "params");
  const rel = await lessonService.imagePath(id, number);
  if (!rel || !isValidExamFileSignature(rel, req.query.e, req.query.s, env.JWT_SECRET)) throw AppError.notFound("Không tìm thấy tệp");
  res.set(PICTURE_HEADERS);
  await storage.send(res, rel, { notFound: "Không tìm thấy tệp" });
});

// Đứng trước giới hạn chung: nộp bài cả chương xin hàng chục đáp án một lúc, đã có answerRevealLimiter chặn
lessonRouter.get("/:id/questions/:number/answer", authenticate, answerRevealLimiter, validate(lessonQuestionParam, "params"), async (req, res) => {
  const { id, number } = getValidated<LessonQuestionParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.answer(id, number, req.user) }));
});

lessonRouter.use(makeLimiter({ limit: 120 }));
lessonRouter.get("/subjects", identify, async (req, res) => {
  res.json(new ResponseClient({ data: await lessonService.subjects(req.user) }));
});
lessonRouter.post("/subjects/:code/purchase", authenticate, validate(subjectCodeParam, "params"), validate(lessonPurchaseBody, "body"), async (req, res) => {
  const { code } = getValidated<SubjectCodeParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.purchase(req.user!.id, code, (req.body as LessonPurchaseBody).expectedPrice) }));
});
lessonRouter.get("/subjects/:code", identify, validate(subjectCodeParam, "params"), async (req, res) => {
  const { code } = getValidated<SubjectCodeParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.outline(code, req.user) }));
});
lessonRouter.get("/:id", identify, validate(lessonParam, "params"), async (req, res) => {
  const { id } = getValidated<LessonParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.read(id, req.user) }));
});
lessonRouter.get("/:id/practice", authenticate, validate(lessonParam, "params"), async (req, res) => {
  const { id } = getValidated<LessonParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.practice(id, req.user) }));
});

lessonRouter.get("/:id/chapter-practice", authenticate, validate(lessonParam, "params"), async (req, res) => {
  const { id } = getValidated<LessonParam>(res, "params");
  res.json(new ResponseClient({ data: await lessonService.practice(id, req.user, true) }));
});

export default lessonRouter;
