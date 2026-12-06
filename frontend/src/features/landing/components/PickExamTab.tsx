import { useAuth } from "@/features/auth/AuthContext";
import { catalogApi } from "@/features/exam-store/catalog.api";
import { PublicSubjectBrowser } from "@/features/exam-store/PublicSubjectBrowser";
import { SubjectBrowser } from "@/features/exam-store/SubjectBrowser";
import { useApi } from "@/shared/hooks/useApi";

// Khối chính của trang chủ: chọn môn rồi mở đề.
// Thành viên dùng đúng Kho đề trong tài khoản (có báo phí trước khi lấy); khách xem danh sách và được dẫn đi đăng ký khi mở đề.
export function PickExamTab() {
  const { user } = useAuth();
  // Đang kiểm tra phiên vẫn vẽ bản khách (có trong HTML của server); người có token được CSS giấu để không nháy
  return user ? <SubjectBrowser compact /> : <GuestPick />;
}

function GuestPick() {
  const subjects = useApi(() => catalogApi.subjects(), []);
  return (
    <div data-guest-only>
      <PublicSubjectBrowser subjects={subjects} compact />
    </div>
  );
}
