import { Router } from "express";
import { answerReportController } from "../controllers/answer-report.controllers";
import { authenticate } from "../middlewares/auth.middlewares";
import { answerRevealLimiter } from "../middlewares/rateLimit.middlewares";
import { validate } from "../middlewares/validate.middlewares";
import { createReportBody } from "../rules/requests/answer-report.request";
import { paginationQuery } from "../utils/pagination";

const answerReportRouter = Router();

answerReportRouter.use(authenticate);

// Lời báo "trùng đáp án hiện tại" cũng cho biết đáp án: đếm chung giới hạn với việc xem đáp án
answerReportRouter.post("/", answerRevealLimiter, validate(createReportBody), answerReportController.create);
answerReportRouter.get("/mine", validate(paginationQuery, "query"), answerReportController.mine);

export default answerReportRouter;
