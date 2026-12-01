import { getGuestId } from "@/shared/api/guest";
import type { Paged } from "@/shared/types/api";

// Địa chỉ API khi web và API khác domain (vd https://api.fepass.top). Để trống khi dev: đi qua proxy của Vite
export const API_ORIGIN = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/+$/, "");
export const BASE = `${API_ORIGIN}/api/v1`;
const TOKEN_KEY = "auth_token";

// Admin đăng nhập thay thành viên: token của thành viên chỉ nằm trong sessionStorage của TAB này,
// token thật của admin (localStorage) giữ nguyên nên các tab khác và phiên của admin không bị ảnh hưởng.
const IMP_KEY = "fepass_impersonate_token";
export const impersonation = {
  active: () => {
    try {
      return !!sessionStorage.getItem(IMP_KEY);
    } catch {
      return false;
    }
  },
  start: (token: string) => {
    try {
      sessionStorage.setItem(IMP_KEY, token);
    } catch {
      /* bỏ qua */
    }
  },
  end: () => {
    try {
      sessionStorage.removeItem(IMP_KEY);
    } catch {
      /* bỏ qua */
    }
  },
};

export const tokenStore = {
  get: () => {
    try {
      return sessionStorage.getItem(IMP_KEY) ?? localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string) => {
    if (impersonation.active()) return; // đang đăng nhập thay: không ghi đè token của admin
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* bỏ qua: trình duyệt chặn lưu trữ */
    }
  },
  clear: () => {
    if (impersonation.active()) return;
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* bỏ qua */
    }
  },
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public errors?: Record<string, string>, // lỗi theo từng trường, để hiện dưới ô nhập
    public retryAfter?: number, // giây phải chờ trước khi thử lại (header Retry-After của lỗi 429)
    public code?: string, // mã lỗi máy đọc được (vd CHAT_QUOTA_EXCEEDED); máy chủ cũ không gửi
  ) {
    super(message);
  }
}

// Khi token hết hạn/không hợp lệ, AuthContext đăng ký hàm này để đăng xuất
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn;
};

type Query = Record<string, string | number | undefined | null>;

// Access token sống ngắn. Hết hạn thì đổi refresh token (cookie httpOnly, JavaScript không đọc được) lấy cái mới.
// "ok" = đã có token mới; "invalid" = phiên hết hạn/bị thu hồi (phải đăng nhập lại); "unavailable" = chưa hỏi được máy chủ (giữ nguyên phiên).
export type RefreshResult = "ok" | "invalid" | "unavailable";
let refreshing: Promise<RefreshResult> | null = null;

// Nhiều request cùng gặp 401 thì chỉ gửi một yêu cầu làm mới và dùng chung kết quả
export function refreshAccessToken(): Promise<RefreshResult> {
  refreshing ??= (async (): Promise<RefreshResult> => {
    // Phiên đăng nhập thay không có refresh token: hết hạn thì thoát về tài khoản admin
    if (impersonation.active()) {
      onUnauthorized?.();
      return "invalid";
    }
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const json = (await res.json().catch(() => null)) as Envelope<{ token: string }> | null;
      if (res.ok && json?.status && json.data?.token) {
        tokenStore.set(json.data.token);
        return "ok";
      }
      if (res.status === 401 || res.status === 403) {
        onUnauthorized?.();
        return "invalid";
      }
      return "unavailable";
    } catch {
      return "unavailable";
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

interface Envelope<T> {
  status: boolean;
  message: string;
  data?: T;
  meta?: Paged<T>["meta"];
  errors?: Record<string, string>;
  code?: string;
}

// Nhiều nơi cùng xin một dữ liệu một lúc (hai thành phần trên trang, hoặc React chạy effect hai lần khi dev) thì chỉ gửi một request
const reading = new Map<string, Promise<Envelope<unknown>>>();

function read<T>(path: string, query?: Query): Promise<Envelope<T>> {
  const key = `${tokenStore.get()} ${path} ${JSON.stringify(query ?? {})}`; // đổi tài khoản thì không dùng chung
  let hit = reading.get(key) as Promise<Envelope<T>> | undefined;
  if (!hit) {
    hit = send<T>("GET", path, undefined, query);
    reading.set(key, hit);
    const done = () => reading.get(key) === hit && reading.delete(key);
    hit.then(done, done); // xong là bỏ: không phải cache, lần xin sau lấy dữ liệu mới
  }
  return hit;
}

async function send<T>(method: string, path: string, body?: unknown, query?: Query, keepalive = false, retried = false, signal?: AbortSignal): Promise<Envelope<T>> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));

  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}${qs.size ? `?${qs}` : ""}`, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        "X-Guest-Id": getGuestId(),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      keepalive, // cho phép request kịp gửi khi trang đang đóng/tải lại
      signal, // lần gọi bị thay bằng lần mới hơn thì huỷ (ô tìm kiếm)
      credentials: "include", // gửi kèm cookie phiên đăng nhập (API khác domain với web)
    });
  } catch {
    throw new ApiError("Không kết nối được máy chủ", 0);
  } finally {
    if (method !== "GET") reading.clear(); // ghi xong: lần đọc sau không được nhận kết quả của request gửi trước đó
  }

  if (res.status === 204) return { status: true, message: "" }; // thành công, không có nội dung (vd DELETE)
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !json?.status) {
    // Chỉ xử lý khi đã gửi token; sai mật khẩu lúc đăng nhập cũng trả 401 nhưng không có token
    if (res.status === 401 && token) {
      if (retried) onUnauthorized?.(); // đã làm mới mà vẫn bị từ chối
      else {
        // Request khác vừa làm mới xong thì dùng luôn token mới, không cần làm mới nữa
        const result = tokenStore.get() !== token ? "ok" : await refreshAccessToken();
        if (result === "ok") return send<T>(method, path, body, query, keepalive, true, signal);
      }
    }
    throw toApiError(res, json);
  }
  return json;
}

// Số giây phải chờ: header Retry-After (giây hoặc ngày giờ), hoặc data.retryAfter nếu máy chủ gửi trong thân
// (header khác domain chỉ đọc được khi máy chủ cho phép qua Access-Control-Expose-Headers)
function retryAfterOf(res: Response, data: unknown): number | undefined {
  const header = res.headers.get("Retry-After");
  let s = Number(header);
  if (header && !Number.isFinite(s)) s = (new Date(header).getTime() - Date.now()) / 1000;
  if (!(s > 0) && data && typeof data === "object" && "retryAfter" in data) s = Number((data as { retryAfter: unknown }).retryAfter);
  return Number.isFinite(s) && s > 0 ? Math.ceil(s) : undefined;
}

export function toApiError(res: Response, json: { message?: string; errors?: Record<string, string>; code?: string; data?: unknown } | null) {
  return new ApiError(json?.message ?? `Lỗi ${res.status}`, res.status, json?.errors, retryAfterOf(res, json?.data), json?.code);
}

export const http = {
  // Lần gọi huỷ được (có signal) đi riêng: huỷ của nơi này không được làm hỏng kết quả của nơi khác
  get: async <T>(path: string, query?: Query, signal?: AbortSignal) => (await (signal ? send<T>("GET", path, undefined, query, false, false, signal) : read<T>(path, query))).data as T,
  post: async <T>(path: string, body?: unknown) => (await send<T>("POST", path, body ?? {})).data as T,
  put: async <T>(path: string, body: unknown, keepalive = false) => (await send<T>("PUT", path, body, undefined, keepalive)).data as T,
  delete: async (path: string) => void (await send<unknown>("DELETE", path)),
  patch: async <T>(path: string, body: unknown) => (await send<T>("PATCH", path, body)).data as T,
  // Danh sách có phân trang: backend trả { data: [...], meta }
  async list<T>(path: string, query?: Query): Promise<Paged<T>> {
    const json = await read<T[]>(path, query);
    return { items: json.data ?? [], meta: json.meta! };
  },
};


// Gửi multipart/form-data (không set Content-Type để browser tự thêm boundary + phần đuôi)
export async function sendForm<T>(method: string, path: string, form: FormData, retried = false): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        "X-Guest-Id": getGuestId(),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: form,
      credentials: "include",
    });
  } catch {
    throw new ApiError("Không kết nối được máy chủ", 0);
  } finally {
    reading.clear();
  }
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !json?.status) {
    // Token hết hạn: làm mới rồi gửi lại một lần, như send()
    if (res.status === 401 && token) {
      if (retried) onUnauthorized?.();
      else if ((tokenStore.get() !== token ? "ok" : await refreshAccessToken()) === "ok") return sendForm<T>(method, path, form, true);
    }
    throw toApiError(res, json);
  }
  return json.data as T;
}
