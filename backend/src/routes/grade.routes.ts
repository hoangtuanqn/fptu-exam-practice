import { Router } from "express";
import type { Request, Response } from "express";
import { authenticate } from "../middlewares/auth.middlewares";
import { makeLimiter } from "../middlewares/rateLimit.middlewares";
import { getValidated, validate } from "../middlewares/validate.middlewares";
import { gradeCalcBody, gradeSettingBody, gradeSyncBody, type GradeCalcBody, type GradeSettingBody, type GradeSyncBody } from "../rules/requests/grade.request";
import { subjectCodeParam, type SubjectCodeParam } from "../rules/requests/subject.request";
import { ResponseClient } from "../rules/response";
import { gradeService } from "../services/grade.service";

// Điểm FAP của chính sinh viên (cá nhân hoá gợi ý ôn thi). Mọi thứ chỉ hoạt động khi sinh viên tự bật đồng bộ.
const gradeRouter = Router();
gradeRouter.use(authenticate, makeLimiter({ limit: 60, message: "Bạn đồng bộ điểm quá nhanh." }));

gradeRouter.get("/me", async (req: Request, res: Response) => {
  res.json(new ResponseClient({ data: await gradeService.overview(req.user!.id) }));
});
gradeRouter.get("/setting", async (req: Request, res: Response) => {
  res.json(new ResponseClient({ data: await gradeService.setting(req.user!.id) }));
});
gradeRouter.put("/setting", validate(gradeSettingBody), async (req: Request, res: Response) => {
  const { enabled } = getValidated<GradeSettingBody>(res);
  res.json(new ResponseClient({ data: await gradeService.setEnabled(req.user!.id, enabled) }));
});
gradeRouter.post("/sync", validate(gradeSyncBody), async (req: Request, res: Response) => {
  res.json(new ResponseClient({ data: await gradeService.sync(req.user!.id, getValidated<GradeSyncBody>(res)) }));
});
// Máy tính điểm tự nhập: khung điểm của môn theo syllabus, và tính điểm từ các số sinh viên gõ (không lưu gì)
gradeRouter.get("/syllabus/:code", validate(subjectCodeParam, "params"), async (_req: Request, res: Response) => {
  res.json(new ResponseClient({ data: await gradeService.syllabus(getValidated<SubjectCodeParam>(res, "params").code) }));
});
gradeRouter.post("/calc", validate(gradeCalcBody), async (_req: Request, res: Response) => {
  res.json(new ResponseClient({ data: await gradeService.calc(getValidated<GradeCalcBody>(res)) }));
});
gradeRouter.delete("/me", async (req: Request, res: Response) => {
  res.json(new ResponseClient({ data: await gradeService.clear(req.user!.id) }));
});

export default gradeRouter;
