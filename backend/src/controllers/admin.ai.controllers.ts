import type { Request, Response } from "express";
import { getValidated } from "../middlewares/validate.middlewares";
import type { ListAdminExamsQuery, UpdateExamBody, UpdateExamQuestionsBody, UuidParam } from "../rules/requests/admin.request";
import type { UpdateAiBody } from "../rules/requests/setting.request";
import { ResponseClient } from "../rules/response";
import { adminExamService } from "../services/admin.exam.service";
import { aiSettingService } from "../services/ai-setting.service";

export const adminAiController = {
  async getSettings(_req: Request, res: Response) {
    res.json(new ResponseClient({ data: await aiSettingService.getForAdmin() }));
  },

  async updateSettings(_req: Request, res: Response) {
    const data = await aiSettingService.update(getValidated<UpdateAiBody>(res));
    res.json(new ResponseClient({ message: "Đã lưu cấu hình AI", data }));
  },

  async listExams(_req: Request, res: Response) {
    const { items, meta } = await adminExamService.list(getValidated<ListAdminExamsQuery>(res, "query"));
    res.json(new ResponseClient({ data: items, meta }));
  },

  async report(_req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    res.json(new ResponseClient({ data: await adminExamService.report(id) }));
  },

  async examDetail(_req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    res.json(new ResponseClient({ data: await adminExamService.detail(id) }));
  },

  // Tệp nhị phân nên không bọc ResponseClient; lỗi vẫn đi qua AppError như thường
  async downloadExam(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    const { zip, filename } = await adminExamService.download(req.user!.id, id);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(zip);
  },

  async saveQuestions(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    const data = await adminExamService.saveQuestions(req.user!.id, id, getValidated<UpdateExamQuestionsBody>(res));
    res.json(new ResponseClient({ message: "Đã lưu đáp án", data }));
  },

  async updateExam(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    const data = await adminExamService.update(req.user!.id, id, getValidated<UpdateExamBody>(res));
    res.json(new ResponseClient({ message: "Đã lưu thông tin đề", data }));
  },

  async removeExam(req: Request, res: Response) {
    const { id } = getValidated<UuidParam>(res, "params");
    await adminExamService.remove(req.user!.id, id);
    res.json(new ResponseClient({ message: "Đã xoá đề" }));
  },
};
