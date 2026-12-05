export const stripSlash = (pathname: string) => pathname.replace(/(.)\/+$/, "$1");

// Link/router của Next không tự thêm "/" khi bật skipTrailingSlashRedirect. Chỉ đường dẫn trang: bỏ qua /api, tệp, địa chỉ ngoài, "?..." và "#..."
export function pageHref(to: string): string {
  const [, path, rest] = /^([^?#]*)(.*)$/s.exec(to)!;
  if (!/^\/(?!\/)/.test(path!) || path!.endsWith("/") || /^\/api(\/|$)/.test(path!) || /\.[^/]*$/.test(path!)) return to;
  return `${path}/${rest}`;
}

// State đi theo từng mục history như react-router: giữ qua tải lại và Back/Forward; địa chỉ tự gõ hay mục mới thì không có
export interface Entry {
  __fpIdx?: number;
  __fpState?: unknown;
}

export interface Pending {
  to: string;
  state: unknown;
}

export const samePage = (url: URL) => stripSlash(url.pathname) + url.search;

// Trường cần ghi vào history.state. pending chỉ áp cho lượt ghi đúng địa chỉ đích; Next tự ghi lại mục hiện tại thì giữ nguyên state
export function entryFields(method: "pushState" | "replaceState", current: Entry | null, to: string, pending: Pending | null): Entry & { used: boolean } {
  const used = pending?.to === to;
  const push = method === "pushState";
  return { used, __fpIdx: (current?.__fpIdx ?? 0) + (push ? 1 : 0), __fpState: used ? pending!.state : push ? undefined : current?.__fpState };
}
