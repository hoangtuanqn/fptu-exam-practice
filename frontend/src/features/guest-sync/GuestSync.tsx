import { useEffect, useRef } from "react";
import { useAuth } from "@/features/auth/AuthContext";
import { examLibraryApi } from "@/features/exam-store/exam-library.api";
import { notifyLibraryChanged } from "@/features/exam-store/libraryEvents";
import { historyApi } from "@/features/history/history.api";
import { resubscribeRooms } from "@/shared/realtime/socket";
import { useToast } from "@/shared/context/ToastContext";
import { pendingAttempt } from "./pendingAttempt";

const RETRY_MS = 3000;
const MAX_TRIES = 3;

// Trình duyệt này đã nhận đề của khách cho tài khoản nào: còn đăng nhập thì không có gì mới để nhận, tải lại trang khỏi gọi lại
const CLAIMED_KEY = "fepass_guest_claimed";
const claimedFor = {
  get: () => {
    try {
      return localStorage.getItem(CLAIMED_KEY);
    } catch {
      return null;
    }
  },
  set: (userId: string | null) => {
    try {
      if (userId) localStorage.setItem(CLAIMED_KEY, userId);
      else localStorage.removeItem(CLAIMED_KEY);
    } catch {
      /* trình duyệt chặn lưu trữ: lần sau nhận lại, không sao */
    }
  },
};

// Không hiển thị gì. Ngay khi khách trở thành thành viên: nhận các đề đã lấy về kho tài khoản
// (kể cả lượt lấy đề đang chạy dở) và lưu bài vừa làm (nếu có) vào lịch sử.
export function GuestSync() {
  const { user, loading } = useAuth();
  const toast = useToast();
  const doneFor = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      // Đang là khách (không phải đang chờ xác thực): khách có thể lấy thêm đề, lần đăng nhập sau phải nhận lại
      if (!loading) {
        doneFor.current = null;
        claimedFor.set(null);
      }
      return;
    }
    if (doneFor.current === user.id) return;
    doneFor.current = user.id;

    void (async () => {
      // Lỗi mạng thì thử lại vài lần, để đề của khách không bị bỏ sót
      const before = claimedFor.get() === user.id;
      let claimed: { claimed: number; jobs: number } | null = before ? { claimed: 0, jobs: 0 } : null;
      for (let i = 0; i < MAX_TRIES && !claimed; i++) {
        if (i > 0) await new Promise((r) => setTimeout(r, RETRY_MS));
        claimed = await examLibraryApi.claim().catch(() => null);
      }
      if (!claimed) doneFor.current = null; // lần đăng nhập/tải trang sau sẽ thử lại
      else {
        claimedFor.set(user.id);
        if (claimed.claimed + claimed.jobs > 0) {
          resubscribeRooms(); // job đang chạy giờ thuộc tài khoản: theo dõi lại bằng quyền mới
          notifyLibraryChanged();
        }
      }

      const pending = pendingAttempt.take();
      let saved = false;
      if (pending) {
        saved = await historyApi.save(pending.examId, pending.payload).then(
          () => true,
          () => false,
        );
      }

      if (saved) toast.success("Đã lưu bài vừa làm vào lịch sử của bạn");
      else if (claimed && claimed.claimed > 0) toast.success(`Đã thêm ${claimed.claimed} đề vào kho của bạn`);
    })();
  }, [user, loading, toast]);

  return null;
}
