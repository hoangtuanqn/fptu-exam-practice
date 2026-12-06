import type { Request } from "express";
import rateLimit, { type Options, type RateLimitInfo } from "express-rate-limit";
import { EXAM_COMMENT_FILE_VIEWS_PER_MINUTE, EXAM_COMMENT_PER_MINUTE, EXAM_LIKE_PER_MINUTE, EXAM_MENTION_SEARCH_PER_MINUTE, EXAM_VOTE_PER_MINUTE } from "../constants/exam-comment";
import { isProd } from "../configs/env";
import { drainingLimitHandler } from "./drain.middlewares";
import { waitText } from "../utils/format";
import { isInternalCall } from "../utils/internal-call";

export const TOO_FAST = "Bạn thao tác quá nhanh.";

type Cause = string | ((req: Request) => string);
// Máy chủ web chỉ đọc dữ liệu công khai nên chỉ GET/HEAD được miễn; đăng nhập, mật khẩu, tiền (POST...) luôn bị đếm
const isInternalRead = (req: Request) =>
  (req.method === "GET" || req.method === "HEAD") && isInternalCall(req.socket.remoteAddress, req.get("x-forwarded-for"), isProd);

type LimiterOptions = Partial<Omit<Options, "message">> & { limit: number; message?: Cause };

/**
 * Bộ giới hạn tốc độ dùng chung: mặc định 60 giây, header chuẩn (có Retry-After), lời nhắn dạng { status, message, code, data } như mọi API khác.
 * `message` là câu nêu NGUYÊN NHÂN (thao tác gì bị chặn); thời gian chờ thật (tính từ lúc bộ đếm reset) được nối vào sau.
 * Không bao giờ nói số lượt hay độ dài cửa sổ.
 */
export const makeLimiter = ({ limit, windowMs = 60 * 1000, message = TOO_FAST, skip, ...rest }: LimiterOptions) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: (req: Request) => {
      const reset = (req as Request & { rateLimit?: RateLimitInfo }).rateLimit?.resetTime;
      const waitMs = reset ? reset.getTime() - Date.now() : windowMs;
      const cause = typeof message === "function" ? message(req) : message;
      return {
        status: false,
        message: `${cause} Vui lòng thử lại sau ${waitText(waitMs)}.`,
        code: "RATE_LIMITED",
        data: { retryAfter: Math.max(1, Math.ceil(waitMs / 1000)) },
      };
    },
    skip: async (req, res) => isInternalRead(req) || ((await skip?.(req, res)) ?? false),
    ...rest,
  });

// Nhiều sinh viên dùng chung IP wifi trường/ký túc xá: chỉ cách này người dùng tự làm được ngay
const SHARED_NETWORK_HINT = "Nếu bạn đang dùng wifi chung (trường, ký túc xá), hãy thử chuyển sang 4G.";

// Yêu cầu quên mật khẩu gửi email thật nên giới hạn chặt hơn: 5 lần / 15 phút / IP
export const forgotPasswordLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: "Bạn đã yêu cầu gửi thư đặt lại mật khẩu quá nhiều lần. Hãy kiểm tra hộp thư (cả mục Spam) trước.",
});

// Làm mới phiên chạy ngầm mỗi khi access token hết hạn; nhiều người dùng chung một IP (mạng trường) nên nới hơn đăng nhập
export const refreshLimiter = makeLimiter({ limit: 1000, message: "Phiên đăng nhập được làm mới quá nhiều lần từ mạng này." });

// Tên thao tác theo đường dẫn của authRouter (một bộ đếm chung cho các route này)
const AUTH_ACTIONS: Record<string, string> = {
  "/register": "đăng ký tài khoản",
  "/reset-password": "đặt lại mật khẩu",
  "/google": "đăng nhập bằng Google",
  "/github": "đăng nhập bằng GitHub",
  "/verify-email": "xác minh email",
};

// Chống bắn phá đăng ký/đặt lại mật khẩu/đăng nhập Google, GitHub 300 lần / 15 phút / IP (rất nhiều sinh viên dùng chung IP wifi trường/ký túc xá)
export const authLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  message: (req) => `Có quá nhiều lượt ${AUTH_ACTIONS[req.path] ?? "thao tác tài khoản"} từ mạng bạn đang dùng. ${SHARED_NETWORK_HINT}`,
});

// Đăng nhập: dò mật khẩu từng tài khoản đã có login-guard (captcha sau 3 lần sai, khoá sau 7 lần),
// nên lớp theo IP này chỉ chặn bắn phá và được nới rộng (nhiều sinh viên dùng chung IP wifi trường)
export const loginLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  message: `Bạn đã thử đăng nhập quá nhiều lần từ mạng này. ${SHARED_NETWORK_HINT}`,
});

// Chống dò giftcode: chỉ đếm các lần nhập SAI, 10 lần / 15 phút / tài khoản
export const giftCodeLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `user:${req.user?.id ?? "anon"}`,
  validate: { keyGeneratorIpFallback: false },
  message: "Bạn đã nhập sai mã quá nhiều lần nên tạm thời chưa nhập được mã mới.",
});

// Gửi bình luận câu hỏi: theo tài khoản (dùng sau authenticate); giới hạn theo ngày đếm trong DB ở exam-comment.service
// Có thể kèm tệp (multipart): đọc bỏ thân trước khi trả 429 để Nginx không trả 502
export const examCommentLimiter = makeLimiter({
  limit: EXAM_COMMENT_PER_MINUTE,
  keyGenerator: (req) => `user:${req.user?.id ?? "anon"}`,
  validate: { keyGeneratorIpFallback: false },
  handler: drainingLimitHandler,
  message: "Bạn gửi bình luận quá nhanh.",
});

// Gợi ý nhắc tên khi gõ @: theo tài khoản
export const examMentionLimiter = makeLimiter({
  limit: EXAM_MENTION_SEARCH_PER_MINUTE,
  keyGenerator: (req) => `user:${req.user?.id ?? "anon"}`,
  validate: { keyGeneratorIpFallback: false },
  message: "Bạn tìm tên quá nhanh.",
});

// Xem tệp đính kèm của bình luận (link ký, không đăng nhập): theo IP
export const commentFileLimiter = makeLimiter({ limit: EXAM_COMMENT_FILE_VIEWS_PER_MINUTE, message: "Bạn mở tệp quá nhanh." });

// Bình chọn đáp án và thích (ảnh câu hỏi, bình luận): theo tài khoản, mỗi loại một bộ đếm
export const examVoteLimiter = makeLimiter({
  limit: EXAM_VOTE_PER_MINUTE,
  keyGenerator: (req) => `user:${req.user?.id ?? "anon"}`,
  validate: { keyGeneratorIpFallback: false },
  message: "Bạn bình chọn quá nhanh.",
});
export const examLikeLimiter = makeLimiter({
  limit: EXAM_LIKE_PER_MINUTE,
  keyGenerator: (req) => `user:${req.user?.id ?? "anon"}`,
  validate: { keyGeneratorIpFallback: false },
  message: "Bạn bấm thích quá nhanh.",
});

// Đếm theo tài khoản hoặc mã khách (dùng sau identify/authenticate)
const byViewer = { keyGenerator: (req: Request) => (req.user ? `user:${req.user.id}` : `guest:${req.guestId ?? "anon"}`), validate: { keyGeneratorIpFallback: false } };
// Xem đáp án từng câu: ôn cả đề dài vẫn đủ, gom đáp án hàng loạt thì bị chặn
export const answerRevealLimiter = makeLimiter({ limit: 600, windowMs: 10 * 60 * 1000, message: "Bạn xem đáp án quá nhanh.", ...byViewer });
// Chấm bài: chấm đi chấm lại nhiều lần là cách dò đáp án
export const gradeLimiter = makeLimiter({ limit: 80, windowMs: 10 * 60 * 1000, message: "Bạn chấm bài quá nhiều lần.", ...byViewer });

