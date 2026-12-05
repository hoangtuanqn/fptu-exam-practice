import { useApi } from "@/shared/hooks/useApi";
import { useAuth } from "./AuthContext";

// useApi cho trang công khai có dữ liệu riêng theo người xem. stale: đã đăng nhập mà dữ liệu đang có
// chưa phải của mình (bản khách do server dựng), nơi dùng phải giấu đi; tải lỗi thì xem `failed`.
export function useViewerApi<T extends object>(fetcher: () => Promise<T>, deps: unknown[], initial?: T) {
  const { user } = useAuth();
  const q = useApi<T & { viewer?: string }>(() => fetcher().then((data) => ({ ...data, viewer: user?.id })), [...deps, user?.id], initial);
  return { ...q, stale: !!user && !!q.data && q.data.viewer !== user.id };
}
