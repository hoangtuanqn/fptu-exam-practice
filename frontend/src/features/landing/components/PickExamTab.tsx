import { useContext } from "react";
import { useAuth } from "@/features/auth/AuthContext";
import { SubjectBrowser } from "@/features/exam-store/SubjectBrowser";
import { GuestPick, GuestPickSlot } from "./GuestPick";

// Khối chính của trang chủ: chọn môn rồi mở đề.
// Thành viên dùng đúng Kho đề trong tài khoản (có báo phí trước khi lấy); khách xem danh sách và được dẫn đi đăng ký khi mở đề.
export function PickExamTab() {
  const { user } = useAuth();
  const guestPick = useContext(GuestPickSlot);
  // Đang kiểm tra phiên vẫn vẽ bản khách (có trong HTML của server); người có token được CSS giấu để không nháy
  return user ? <SubjectBrowser compact /> : (guestPick ?? <GuestPick />);
}
