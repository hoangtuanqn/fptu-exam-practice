import type { Request, Response } from "express";
import { env } from "../configs/env";
import { HTTP_STATUS } from "../constants/httpStatus";
import { getValidated } from "../middlewares/validate.middlewares";
import type { GradeBody } from "../rules/requests/attempt.request";
import type { QuestionParam } from "../rules/requests/exam-comment.request";
import { examAnswerService } from "../services/exam-answer.service";
import { isValidExamFileSignature } from "../utils/exam-path";
import { answerSubject } from "../utils/file-url";
import type { UuidParam } from "../rules/requests/admin.request";
import type { AttachmentParam, AttachmentQuery, ListExamsQuery } from "../rules/requests/exam.request";
import type { SubmitAttemptBody } from "../rules/requests/attempt.request";
import { hasTopicReport, hasUnlimitedReview } from "../utils/pro";
import { AppError } from "../rules/error";
import { ResponseClient } from "../rules/response";
import { attemptService } from "../services/attempt.service";
import { examService } from "../services/exam.service";
import { actorOf } from "../utils/actor";
import { attachmentHeaders } from "../utils/attachment";

export const examController = {
  async listMine(req: Request, res: Response) {
    const { items, meta } = await examService.listMine(actorOf(req).owner, getValidated<ListExamsQuery>(res, "query"));
    res.json(new ResponseClient({ data: items, meta }));
  },

  async get(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    res.json(new ResponseClient({ data: await examService.getDetail(actorOf(req), id) }));
  },

  async claim(req: Request, res: Response) {
    const data = await examService.claimGuestLibrary(req.user!.id, req.guestId);
    res.json(new ResponseClient({ data }));
  },

  async answers(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    res.json(new ResponseClient({ data: await examService.getAnswers(actorOf(req), id) }));
  },

  async revealAnswer(req: Request, res: Response) {
    const { id, number } = getValidated<QuestionParam>(res, "params");
    const signed = isValidExamFileSignature(answerSubject(id, number), req.query.e, req.query.s, env.JWT_SECRET);
    res.json(new ResponseClient({ data: await examAnswerService.reveal(actorOf(req), id, number, signed) }));
  },

  async grade(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    res.json(new ResponseClient({ data: await examAnswerService.grade(actorOf(req), id, getValidated<GradeBody>(res)) }));
  },

  async opened(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    await examService.markOpened(actorOf(req), id);
    res.json(new ResponseClient({ data: { ok: true } }));
  },

  async retrySolve(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    res.json(new ResponseClient({ data: await examService.retrySolve(actorOf(req), id) }));
  },

  // Stream tệp (sendFile hỗ trợ Range cho video). nosniff đã có từ helmet; đặt lại cho chắc vì đây là nội dung từ bên ngoài.
  async attachment(req: Request, res: Response) {
    const { examId, attachmentId } = getValidated<AttachmentParam>(res, "params");
    const { download } = getValidated<AttachmentQuery>(res, "query");
    const file = await examService.getAttachmentFile(examId, attachmentId);
    const headers = attachmentHeaders(file.name, file.filePath, download === "1");
    // PDF mở xem: cho trang web (CLIENT_URL) nhúng vào khung xem trước; helmet mặc định chỉ cho cùng origin nên khung ở web khác bị chặn
    if (headers["Content-Type"] === "application/pdf" && headers["Content-Disposition"].startsWith("inline")) {
      res.removeHeader("X-Frame-Options");
      res.setHeader("Content-Security-Policy", `frame-ancestors ${env.CLIENT_URL}`);
    }
    res.set({
      ...headers,
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin", // web khác origin nhúng được pdf/video như ảnh đề
      "Cache-Control": "private, max-age=86400",
    });
    await new Promise<void>((resolve, reject) =>
      res.sendFile(file.abs, { dotfiles: "allow" }, (err) => (err && !res.headersSent ? reject(AppError.notFound("Không tìm thấy tệp")) : resolve())),
    );
  },

  async submitAttempt(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    const data = await attemptService.submit(actorOf(req), id, getValidated<SubmitAttemptBody>(res), { unlimitedReview: hasUnlimitedReview(req.user), topicReport: hasTopicReport(req.user) });
    res.status(HTTP_STATUS.CREATED).json(new ResponseClient({ message: "Đã lưu lịch sử làm bài", data }));
  },
};
