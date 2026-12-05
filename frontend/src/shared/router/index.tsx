"use client";

// Cùng cách gọi như react-router, chạy trên Next App Router
import NextLink from "next/link";
import { useParams as useNextParams, usePathname, useRouter, useSearchParams as useNextSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore, type AnchorHTMLAttributes, type ReactNode } from "react";
import { pageHref, putState, readState, stripSlash } from "./navState";

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
}

// Next giữ history.state nên chỉ chèn thêm số thứ tự (__fpIdx) để biết còn trang trước trong ứng dụng không.
// visit đổi sau mỗi lần điều hướng, kể cả bấm lại đúng địa chỉ đang xem (location.key).
let visit = 0;
let pending = false;
const listeners = new Set<() => void>();
const emit = () => queueMicrotask(() => listeners.forEach((l) => l())); // Next ghi history trong insertion effect, không được setState ngay
const historyIdx = () => (window.history.state as { __fpIdx?: number } | null)?.__fpIdx ?? 0;

if (typeof window !== "undefined") {
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (data, unused, url) => {
      original({ ...data, __fpIdx: historyIdx() + (method === "pushState" ? 1 : 0) }, unused, url);
      if (!pending) return;
      pending = false;
      visit++;
      emit();
    };
  }
  window.addEventListener("popstate", () => {
    visit++;
    emit();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const canGoBack = () => historyIdx() > 0;

function go(router: ReturnType<typeof useRouter>, to: string, { replace, state }: NavigateOptions) {
  const url = new URL(pageHref(to), window.location.href);
  putState(url.pathname, state);
  const href = url.pathname + url.search + url.hash;
  pending = true;
  // Chỉ đổi query/#: ghi thẳng history (Next tự cập nhật hook), không tải lại và không nhảy cuộn
  if (stripSlash(url.pathname) === stripSlash(window.location.pathname)) window.history[replace ? "replaceState" : "pushState"](null, "", href);
  else router[replace ? "replace" : "push"](href, { scroll: false }); // cuộn đầu trang do ScrollToTop lo
}

export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to: string | number, options: NavigateOptions = {}) => {
      if (typeof to === "number") window.history.go(to);
      else go(router, to, options);
    },
    [router],
  );
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { to: string } & NavigateOptions;

export function Link({ to, replace, state, ...rest }: LinkProps) {
  const router = useRouter();
  const href = pageHref(to);
  return (
    <NextLink
      {...rest}
      href={href}
      // Chỉ chạy khi chuyển trang trong ứng dụng (không tính mở tab mới, hoặc onClick đã preventDefault)
      onNavigate={(e) => {
        e.preventDefault();
        const url = new URL(href, window.location.href);
        const same = url.href === window.location.href;
        go(router, href, { replace: replace ?? same, state });
      }}
    />
  );
}

type NavState = { isActive: boolean };

export function NavLink({ to, end, className, children, ...rest }: Omit<LinkProps, "className" | "children"> & {
  end?: boolean;
  className?: string | ((s: NavState) => string);
  children?: ReactNode | ((s: NavState) => ReactNode);
}) {
  const current = stripSlash(usePathname()).toLowerCase();
  const target = stripSlash(to.split(/[?#]/)[0]!).toLowerCase();
  const isActive = current === target || (!end && current.startsWith(`${target}/`));
  return (
    <Link
      {...rest}
      to={to}
      aria-current={isActive ? "page" : undefined}
      className={typeof className === "function" ? className({ isActive }) : [className, isActive && "active"].filter(Boolean).join(" ")}
    >
      {typeof children === "function" ? children({ isActive }) : children}
    </Link>
  );
}

export function Navigate({ to, replace, state }: { to: string } & NavigateOptions) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace, state });
  }, [to, replace]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function useLocation() {
  const pathname = stripSlash(usePathname());
  // Lúc prerender không gọi useSearchParams để trang dùng useLocation không cần Suspense (biến môi trường cố định nên thứ tự hook không đổi)
  const params = typeof window === "undefined" ? null : useNextSearchParams(); // eslint-disable-line react-hooks/rules-of-hooks
  const key = useSyncExternalStore(subscribe, () => (visit ? String(visit) : "default"), () => "default");
  const query = params?.toString() ?? "";
  const raw = typeof window === "undefined" ? "" : window.location.search;
  // Giữ nguyên cách mã hoá trên thanh địa chỉ; lúc đang chuyển trang địa chỉ chưa đổi thì lấy theo Next
  const search = new URLSearchParams(raw).toString() === query ? raw : query && `?${query}`;
  // hash đọc tại thời điểm render; cần giá trị chắc chắn mới thì đọc window.location.hash trong effect
  const hash = typeof window === "undefined" ? "" : window.location.hash;
  return { pathname, search, hash, key, state: readState(pathname) };
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>() {
  const params = useNextParams();
  return useMemo(() => Object.fromEntries(Object.entries(params ?? {}).map(([k, v]) => [k, decodeURIComponent(String(v))])) as Partial<T>, [params]);
}

type SearchInit = URLSearchParams | Record<string, string>;

// Trang prerender gọi hook này phải nằm trong <Suspense>
export function useSearchParams() {
  const next = useNextSearchParams();
  const navigate = useNavigate();
  const params = useMemo(() => new URLSearchParams(next.toString()), [next]);
  const set = useCallback(
    (init: SearchInit | ((prev: URLSearchParams) => SearchInit), options?: NavigateOptions) => {
      const value = typeof init === "function" ? init(new URLSearchParams(window.location.search)) : init;
      const query = new URLSearchParams(value).toString();
      navigate(window.location.pathname + (query && `?${query}`), options);
    },
    [navigate],
  );
  return [params, set] as const;
}
