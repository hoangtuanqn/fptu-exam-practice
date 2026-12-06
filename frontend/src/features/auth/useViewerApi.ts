import { useApi } from "@/shared/hooks/useApi";
import { useAuth } from "./AuthContext";

// useApi cho trang công khai có dữ liệu riêng theo người xem. stale: đã đăng nhập mà dữ liệu đang có
// chưa phải của mình (bản khách do server dựng), nơi dùng phải giấu đi; tải lỗi thì xem `failed`.
export function useViewerApi<T extends object>(fetcher: () => Promise<T>, deps: unknown[], initial?: T) {
  const { user, loading } = useAuth();
  const q = useApi<T & { viewer?: string }>(
    // Chưa biết ai đang xem (đang kiểm tra token): chờ, đừng gọi một lần cho khách rồi lại gọi lần nữa cho thành viên
    () => (loading ? new Promise<never>(() => undefined) : fetcher().then((data) => ({ ...data, viewer: user?.id }))),
    [...deps, loading ? null : user?.id],
    initial,
  );
  return { ...q, stale: !!user && !!q.data && q.data.viewer !== user.id };
}
