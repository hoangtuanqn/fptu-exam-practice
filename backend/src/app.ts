import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env, storageDir } from "./configs/env";
import { storage } from "./configs/storage";
import { errorHandler, notFoundHandler } from "./middlewares/error.middlewares";
import { examFilesRouter } from "./middlewares/examFiles.middlewares";
import rootRouter from "./routes/root.routes";
import { isPublicStaticPath, publicStaticKey } from "./utils/public-static";

const CORS_PREFLIGHT_MAX_AGE_SEC = 2 * 60 * 60; // trần của Chrome

// express.static cho R2: cùng tập đường dẫn (chỉ GET/HEAD đã qua isPublicStaticPath), cùng cache
const publicFromStorage: express.RequestHandler = (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  storage.send(res, publicStaticKey(req.path)!, { notFound: "Không tìm thấy tệp", cacheControl: "public, max-age=604800, immutable" }).catch(next);
};

// Tách app khỏi việc listen để dễ test
export const createApp = () => {
  const app = express();

  if (env.TRUST_PROXY > 0) app.set("trust proxy", env.TRUST_PROXY); // sau Nginx: req.ip là IP thật của người dùng

  app.use(helmet());
  // Content-Disposition phải được expose, nếu không trình duyệt (khác origin) không đọc được tên file tải về
  // maxAge: trình duyệt nhớ kết quả preflight (mặc định chỉ 5 giây), request lặp lại cùng địa chỉ (tự lưu bài...) khỏi tốn thêm một lượt OPTIONS
  app.use(cors({ origin: env.CLIENT_URL, credentials: true, maxAge: CORS_PREFLIGHT_MAX_AGE_SEC, exposedHeaders: ["Content-Disposition", "Retry-After", "RateLimit-Reset", "Idempotent-Replay"] }));
  app.use(express.json({ limit: "100kb" }));

  // Ảnh đề (exams/...) cần danh tính và đề phải thuộc kho của người xem; các tệp khác (ví dụ ảnh đại diện) đi tiếp xuống static bên dưới
  app.use("/api/v1/files", examFilesRouter);

  // Tệp tĩnh còn lại: chỉ ảnh đại diện. Cho phép trang web ở origin khác nhúng (helmet mặc định chỉ cho cùng origin)
  app.use(
    "/api/v1/files",
    (req, res, next) => {
      if (!isPublicStaticPath(req.path)) return notFoundHandler(req, res, next);
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      next();
    },
    storage.remote ? publicFromStorage : express.static(storageDir, { maxAge: "7d", immutable: true, index: false, dotfiles: "ignore" }),
  );

  app.use("/api/v1", rootRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
