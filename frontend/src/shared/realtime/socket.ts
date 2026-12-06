import { io, type Socket } from "socket.io-client";
import { getGuestId } from "@/shared/api/guest";
import { API_ORIGIN, refreshAccessToken, tokenStore } from "@/shared/api/client";
import { EVENTS, SOCKET_PATH, type RoomKind } from "./events";

/**
 * Một kết nối socket dùng chung cho cả ứng dụng, tạo khi cần đến lần đầu.
 * Các màn hình chỉ gọi `subscribeRoom`; việc vào lại phòng sau khi mất kết nối nằm ở đây.
 */
let socket: Socket | null = null;
type RoomId = string | number; // exam: UUID string, job: number
const rooms = new Map<string, { kind: RoomKind; id: RoomId; count: number }>();
const key = (kind: RoomKind, id: RoomId) => `${kind}:${id}`;

const join = (s: Socket, kind: RoomKind, id: RoomId) => s.emit(EVENTS.subscribe, { room: kind, id });

// Nhiều nơi cùng theo dõi một phòng trong một lượt (hai hook lúc mở đề) chỉ gửi một lần vào phòng: gửi sau khi mọi handler đã gắn.
// Lúc đó mất kết nối thì thôi ("connect" sẽ vào lại); đã bỏ theo dõi hết thì không vào nữa.
const joining = new Set<string>();
function joinSoon(s: Socket, k: string) {
  if (joining.has(k)) return;
  joining.add(k);
  queueMicrotask(() => {
    joining.delete(k);
    const room = rooms.get(k);
    if (room && s.connected) join(s, room.kind, room.id);
  });
}

function getSocket(): Socket {
  if (socket) return socket;
  socket = io(API_ORIGIN || undefined, {
    path: SOCKET_PATH,
    // Đọc lại mỗi lần (tái) kết nối để luôn dùng token hiện tại
    auth: (cb) => cb({ token: tokenStore.get() ?? undefined, guestId: getGuestId() }),
    transports: ["websocket", "polling"],
  });
  // Server không nhớ phòng sau khi mất kết nối: vào lại tất cả phòng đang theo dõi
  socket.on("connect", () => {
    rooms.forEach((r) => join(socket!, r.kind, r.id));
    if (currentPage) socket!.emit(EVENTS.presencePage, currentPage);
  });
  // Token hết hạn lúc nối lại: server từ chối và không tự thử lại. Làm mới token rồi nối lại.
  socket.on("connect_error", (err) => {
    if (err.message !== "unauthorized" || !tokenStore.get()) return;
    void refreshAccessToken().then((r) => r === "ok" && socket?.connect());
  });
  return socket;
}

let currentPage = "";
/** Báo cho server trang đang xem (để admin biết ai đang ở đâu). Gửi lại mỗi lần (tái) kết nối. */
export function reportPage(page: string) {
  currentPage = page;
  const s = getSocket();
  if (s.connected) s.emit(EVENTS.presencePage, page);
}

export const isRealtimeConnected = () => socket?.connected ?? false;

// Vào lại mọi phòng đang theo dõi. Dùng khi quyền xem đổi mà kết nối vẫn giữ (ví dụ job của khách vừa được chuyển về tài khoản)
export function resubscribeRooms() {
  if (socket?.connected) rooms.forEach((r) => join(socket!, r.kind, r.id));
}

// Đăng nhập/đăng xuất đổi danh tính: nối lại để server xác thực theo tài khoản mới
export function refreshRealtimeAuth() {
  if (!socket) return;
  socket.disconnect().connect();
}

/** Theo dõi một phòng (đề hoặc job). Trả về hàm hủy. Server gửi ngay trạng thái hiện tại sau khi vào phòng. */
export function subscribeRoom<T>(kind: RoomKind, id: RoomId, event: string, handler: (payload: T) => void): () => void {
  const s = getSocket();
  const k = key(kind, id);
  const entry = rooms.get(k);
  if (entry) entry.count++;
  else rooms.set(k, { kind, id, count: 1 });
  // Phòng đã theo dõi cũng vào lại, để server gửi lại trạng thái hiện tại cho handler mới (join phía server lặp lại không sao)
  if (s.connected) joinSoon(s, k);
  s.on(event, handler);

  return () => {
    s.off(event, handler);
    const e = rooms.get(k);
    if (!e) return;
    if (--e.count <= 0) {
      rooms.delete(k);
      s.emit(EVENTS.unsubscribe, { room: kind, id });
    }
  };
}

/** Lắng nghe một sự kiện server đẩy xuống không cần vào phòng (ví dụ thông báo cho admin). Trả về hàm hủy. */
export function onServerEvent<T>(event: string, handler: (payload: T) => void): () => void {
  const s = getSocket();
  s.on(event, handler);
  return () => {
    s.off(event, handler);
  };
}

/** Báo cho các màn hình biết kết nối còn sống hay không (để dự phòng bằng hỏi định kỳ khi mất kết nối). */
export function onConnectionChange(fn: (connected: boolean) => void): () => void {
  const s = getSocket();
  const up = () => fn(true);
  const down = () => fn(false);
  s.on("connect", up);
  s.on("disconnect", down);
  s.on("connect_error", down);
  return () => {
    s.off("connect", up);
    s.off("disconnect", down);
    s.off("connect_error", down);
  };
}
