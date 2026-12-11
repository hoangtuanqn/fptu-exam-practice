import { Router } from "express";
import type { Request, Response } from "express";
import { authenticate } from "../middlewares/auth.middlewares";
import { makeLimiter } from "../middlewares/rateLimit.middlewares";
import { getValidated, validate } from "../middlewares/validate.middlewares";
import { gradeSettingBody, gradeSyncBody, gradeTryBody, type GradeSettingBody, type GradeSyncBody, type GradeTryBody } from "../rules/requests/grade.request";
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
// Xem trước điểm khi nhập thử vào các cột chưa có điểm: tính lại như /me nhưng không lưu gì
gradeRouter.post("/me/try", validate(gradeTryBody), async (req: Request, res: Response) => {
  const tryScores = Object.fromEntries(getValidated<GradeTryBody>(res).edits.map((e) => [e.courseId, Object.fromEntries(Object.entries(e.scores).map(([i, v]) => [Number(i), v]))]));
  res.json(new ResponseClient({ data: await gradeService.overview(req.user!.id, tryScores) }));
});
gradeRouter.delete("/me", async (req: Request, res: Response) => {
  res.json(new ResponseClient({ data: await gradeService.clear(req.user!.id) }));
});

export default gradeRouter;
