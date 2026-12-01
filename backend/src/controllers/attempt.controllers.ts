import type { Request, Response } from "express";
import { getValidated } from "../middlewares/validate.middlewares";
import type { UuidParam } from "../rules/requests/admin.request";
import type { AttemptQuestionParam, AttemptSummaryQuery, ListAttemptsQuery } from "../rules/requests/attempt.request";
import { ResponseClient } from "../rules/response";
import { attemptService } from "../services/attempt.service";

export const attemptController = {
  async list(req: Request, res: Response) {
    const { items, meta } = await attemptService.listMine(req.user!.id, getValidated<ListAttemptsQuery>(res, "query"));
    res.json(new ResponseClient({ data: items, meta }));
  },

  async summary(req: Request, res: Response) {
    const { examId } = getValidated<AttemptSummaryQuery>(res, "query");
    res.json(new ResponseClient({ data: await attemptService.summary(req.user!.id, examId) }));
  },

  async revealAnswer(req: Request, res: Response) {
    const { id, number } = getValidated<AttemptQuestionParam>(res, "params");
    res.json(new ResponseClient({ data: await attemptService.reveal(req.user!.id, id, number) }));
  },

  async get(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    res.json(new ResponseClient({ data: await attemptService.getMine(req.user!.id, id) }));
  },
};
