// Thay cho state của react-router: Next giữ history.state cho riêng nó nên state đi theo đường dẫn đích, lưu trong tab
const slot = (path: string) => `fepass.nav:${stripSlash(path.split(/[?#]/)[0]!)}`;

export const stripSlash = (pathname: string) => pathname.replace(/(.)\/+$/, "$1");

// Link/router của Next không tự thêm "/" khi bật skipTrailingSlashRedirect. Chỉ đường dẫn trang: bỏ qua /api, tệp, địa chỉ ngoài, "?..." và "#..."
export function pageHref(to: string): string {
  const [, path, rest] = /^([^?#]*)(.*)$/s.exec(to)!;
  if (!/^\/(?!\/)/.test(path!) || path!.endsWith("/") || /^\/api(\/|$)/.test(path!) || /\.[^/]*$/.test(path!)) return to;
  return `${path}/${rest}`;
}

export function putState(path: string, state: unknown): void {
  try {
    if (state === undefined || state === null) sessionStorage.removeItem(slot(path));
    else sessionStorage.setItem(slot(path), JSON.stringify(state));
  } catch {
    // trình duyệt chặn lưu trữ: chỉ mất việc quay lại trang trước đó
  }
}

export function readState(path: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(slot(path)) ?? "null");
  } catch {
    return null;
  }
}
