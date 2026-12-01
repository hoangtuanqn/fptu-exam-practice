import { Router } from "express";
import { attemptController } from "../controllers/attempt.controllers";
import { authenticate } from "../middlewares/auth.middlewares";
import { answerRevealLimiter } from "../middlewares/rateLimit.middlewares";
import { validate } from "../middlewares/validate.middlewares";
import { uuidParam } from "../rules/requests/admin.request";
import { attemptQuestionParam, attemptSummaryQuery, listAttemptsQuery } from "../rules/requests/attempt.request";

const attemptRouter = Router();

attemptRouter.use(authenticate);

attemptRouter.get("/", validate(listAttemptsQuery, "query"), attemptController.list);
attemptRouter.get("/summary", validate(attemptSummaryQuery, "query"), attemptController.summary);
attemptRouter.get("/:id", validate(uuidParam, "params"), attemptController.get);
attemptRouter.get("/:id/questions/:number/answer", answerRevealLimiter, validate(attemptQuestionParam, "params"), attemptController.revealAnswer);

export default attemptRouter;
