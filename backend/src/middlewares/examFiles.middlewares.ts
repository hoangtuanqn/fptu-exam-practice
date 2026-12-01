import { type Request, type RequestHandler, type Response, Router } from "express";
import { env, storageDir } from "../configs/env";
import { examRepository } from "../repositories/exam.repository";
import { AppError } from "../rules/error";
import { examService } from "../services/exam.service";
import { imageWatermarkService } from "../services/image-watermark.service";
import { actorOf } from "../utils/actor";
import { examRelPath, isValidExamFileSignature } from "../utils/exam-path";
import { resolveInside } from "../utils/exam-zip";
import { identify } from "./auth.middlewares";
import { getValidated } from "./validate.middlewares";
import type { AttachmentParam } from "../rules/requests/exam.request";
import { attachmentSubject, questionImageSubject } from "../utils/file-url";
import type { QuestionParam } from "../rules/requests/exam-comment.request";
import { makeLimiter } from "./rateLimit.middlewares";

// Ảnh đề (và mọi tệp dưới exams/<threadId>/) KHÔNG còn công khai: phải kèm danh tính (token hoặc ID khách) và đề phải nằm trong kho của người xem.
// Trình duyệt tải bằng fetch có header rồi hiển thị bằng blob, nên trên trang không có link ảnh dùng được ở nơi khác.
// Xem tối đa chừng này ảnh trong 5 phút cho mỗi tài khoản/khách: mở cả đề dài vẫn đủ, tải hàng loạt thì bị chặn
export const examImageLimiter = makeLimiter({
  limit: 600,
  windowMs: 5 * 60 * 1000,
  keyGenerator: (req: Request) => (req.user ? `user:${req.user.id}` : `guest:${req.guestId ?? "anon"}`),
  validate: { keyGeneratorIpFallback: false },
  message: "Bạn xem ảnh đề quá nhanh.",
});

const IMAGE_FILE = /\.(webp|png|jpe?g)$/i;

type ExamFile = Exclude<ReturnType<typeof examRelPath>, "blocked" | null>;

// Chủ kho (có đề dùng đúng tệp ấy) hoặc admin; người khác nhận 404
const assertFileAccess = (req: Request, info: ExamFile) =>
  "bank" in info ? examService.assertBankFileAccess(actorOf(req), info.rel) : examService.assertThreadFileAccess(actorOf(req), info.threadId);

async function send(req: Request, res: Response, info: ExamFile) {
  const abs = resolveInside(storageDir, info.rel);
  if (!abs) throw AppError.notFound("Không tìm thấy tệp");
  // private: chỉ trình duyệt của người xem được giữ; không để proxy/CDN dùng chung bản có danh tính khác
  res.set({ "Cache-Control": "private, max-age=3600", "Cross-Origin-Resource-Policy": "cross-origin", "X-Content-Type-Options": "nosniff" });
  if (env.IMAGE_WATERMARK && IMAGE_FILE.test(abs)) {
    const actor = actorOf(req);
    // Không xử lý được (tệp hỏng, thiếu tệp): vẫn trả như thường để người học không bị chặn, ghi log để sửa
    const picture = await imageWatermarkService.stamped(abs, actor.owner).catch((err: Error) => void console.error(`[watermark] ${info.rel}: ${err.message}`));
    if (picture) return void res.type("image/webp").send(picture);
  }
  await new Promise<void>((resolve, reject) =>
    res.sendFile(abs, { dotfiles: "deny" }, (err) => (err && !res.headersSent ? reject(AppError.notFound("Không tìm thấy tệp")) : resolve())),
  );
}

// Đường theo tên tệp trong kho: chỉ trang quản trị dùng. Người dùng lấy ảnh theo đề và số câu (questionImage)
const serve: RequestHandler = async (req, res) => {
  const info = examRelPath(req.path);
  if (!info || info === "blocked" || !actorOf(req).isAdmin) throw AppError.notFound("Không tìm thấy tệp");
  await assertFileAccess(req, info);
  await send(req, res, info);
};

/**
 * Ảnh một câu. Link có chữ ký ngắn hạn (trang "Câu hay ra" không buộc người xem; xem thử đề chưa mua buộc vào đúng tài khoản)
 * thì không cần có đề trong kho; còn lại phải là đề của người xem hoặc admin. Dùng sau identify và validate(questionParam).
 */
export const questionImage: RequestHandler = async (req, res) => {
  const { id, number } = getValidated<QuestionParam>(res, "params");
  const question = await examRepository.findQuestionImage(id, number);
  const info = question && examRelPath(`/${question.imagePath}`);
  if (!info || info === "blocked") throw AppError.notFound("Không tìm thấy tệp");
  const subject = questionImageSubject(id, number);
  const signed = isValidExamFileSignature(subject, req.query.e, req.query.s, env.JWT_SECRET) || (!!req.user && isValidExamFileSignature(subject, req.query.e, req.query.s, env.JWT_SECRET, Date.now(), req.user.id));
  if (!signed) await assertFileAccess(req, info);
  await send(req, res, info);
};

/** Tệp đính kèm: qua được bằng chữ ký của liên kết app đã phát, hoặc danh tính có đề trong kho. Dùng sau validate(attachmentParam). */
export const attachmentAccess: RequestHandler = (req, res, next) => {
  const { examId, attachmentId } = getValidated<AttachmentParam>(res, "params");
  if (isValidExamFileSignature(attachmentSubject(examId, attachmentId), req.query.e, req.query.s, env.JWT_SECRET)) return next();
  return identify(req, res, (err?: unknown) => (err ? next(err) : examService.assertAccess(actorOf(req), examId).then(() => next(), next)));
};

/** Gắn trước express.static ở /api/v1/files: đường dẫn ngoài exams/ (ví dụ ảnh đại diện) đi tiếp xuống static như cũ. */
export const examFilesRouter = (() => {
  const router = Router();
  router.use((req, _res, next) => (examRelPath(req.path) ? next() : next("router"))); // "blocked" cũng vào đây để bị 404, không rơi xuống static
  router.use(identify, examImageLimiter, serve);
  return router;
})();
