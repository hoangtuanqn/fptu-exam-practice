import { Badge, type Tone } from "@/shared/ui/Badge";
import type { BankTxStatus, DepositStatus, GiftCodeStatus, ReportStatus, Role, TransactionType, User, UserStatus } from "@/shared/types/api";

// Gom nhãn + màu của mọi trạng thái vào một chỗ để panel user và admin hiển thị giống nhau
const DEPOSIT: Record<DepositStatus, [string, Tone]> = {
  PENDING: ["Chờ thanh toán", "warning"],
  PAID: ["Đã thanh toán", "success"],
  EXPIRED: ["Hết hạn", "neutral"],
};
const USER: Record<UserStatus, [string, Tone]> = {
  ACTIVE: ["Hoạt động", "success"],
  BANNED: ["Bị khoá", "danger"],
};
const ROLE: Record<Role, [string, Tone]> = {
  ADMIN: ["Quản trị", "info"],
  USER: ["Thành viên", "neutral"],
};
const GIFT: Record<GiftCodeStatus, [string, Tone]> = {
  ACTIVE: ["Đang dùng được", "success"],
  DISABLED: ["Đã tắt", "neutral"],
  EXPIRED: ["Hết hạn", "warning"],
  USED_UP: ["Hết lượt", "warning"],
};
const REPORT: Record<ReportStatus, [string, Tone]> = {
  PENDING: ["Chờ duyệt", "warning"],
  APPROVED: ["Đã xác nhận", "success"],
  REJECTED: ["Từ chối", "neutral"],
};
const BANK: Record<BankTxStatus, [string, Tone]> = {
  MATCHED: ["Đã khớp", "success"],
  UNMATCHED: ["Chưa khớp", "warning"],
};

export const TRANSACTION_LABEL: Record<TransactionType, string> = {
  DEPOSIT: "Nạp credit",
  GIFT_CODE: "Nhập giftcode",
  REPORT_REWARD: "Thưởng báo cáo đáp án",
  EXPLAIN_CHARGE: "Giải thích câu hỏi (AI)",
  EXPLAIN_REFUND: "Hoàn phí giải thích AI",
  REFERRAL_BONUS: "Thưởng giới thiệu",
  REFERRAL_COMMISSION: "Hoa hồng giới thiệu",
  ADMIN_ADJUST: "Điều chỉnh bởi quản trị",
  CRAWL_CHARGE: "Phí lấy đề",
  CRAWL_REFUND: "Hoàn phí lấy đề",
  SIGNUP_BONUS: "Tặng khi đăng ký",
  DEPOSIT_BONUS: "Thưởng nạp tiền",
  PE_CHARGE: "Tải tài nguyên đề PE",
  PE_REFUND: "Hoàn phí tải đề PE",
  COURSERA_CHARGE: "Đặt đơn Coursera",
  COURSERA_REFUND: "Hoàn phí Coursera",
  PLAN_CHARGE: "Mua gói Pro",
  LESSON_CHARGE: "Mở khoá Bí Kíp FE",
  CHECKIN_REWARD: "Thưởng điểm danh",
  CREDIT_EXPIRED: "Credit hết hạn",
};

const make =
  <K extends string>(map: Record<K, [string, Tone]>) =>
  ({ value }: { value: K }) => (
    <Badge tone={map[value][1]}>{map[value][0]}</Badge>
  );

export const DepositStatusBadge = make(DEPOSIT);
// Trạng thái xoá tài khoản được ưu tiên hơn khoá / hoạt động
export function UserStatusBadge({ user }: { user: Pick<User, "status" | "deleteRequestedAt" | "deletedAt"> }) {
  if (user.deletedAt) return <Badge tone="neutral">Đã xoá</Badge>;
  if (user.deleteRequestedAt) return <Badge tone="warning">Chờ xoá</Badge>;
  return <Badge tone={USER[user.status][1]}>{USER[user.status][0]}</Badge>;
}
export const RoleBadge = make(ROLE);
export const BankTxBadge = make(BANK);
export const GiftCodeStatusBadge = make(GIFT);
export const ReportStatusBadge = make(REPORT);

