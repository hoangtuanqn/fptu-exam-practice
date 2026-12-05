"use client";

// Cùng cách gọi như react-router, chạy trên Next App Router
import NextLink from "next/link";
import { useParams as useNextParams, usePathname, useRouter, useSearchParams as useNextSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useSyncExternalStore, type AnchorHTMLAttributes, type ReactNode } from "react";
import { entryFields, pageHref, samePage, stripSlash, type Entry, type Pending } from "./navState";

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
}

// Next giữ history.state nên chỉ chèn thêm trường riêng: số thứ tự (còn trang trước trong ứng dụng không) và state điều hướng.
// repeat đếm số lần bấm lại đúng địa chỉ đang xem, để location.key vẫn đổi.
interface Store {
  pending: Pending | null;
  repeat: number;
  listeners: Set<() => void>;
}

function createStore(): Store {
  const created: Store = { pending: null, repeat: 0, listeners: new Set() };
  if (typeof window === "undefined") return created;
  const emit = () => queueMicrotask(() => created.listeners.forEach((l) => l())); // Next ghi history trong insertion effect, không được setState ngay
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (data, unused, url) => {
      const to = samePage(new URL(url ?? window.location.href, window.location.href));
      const { used, ...fields } = entryFields(method, window.history.state as Entry | null, to, created.pending);
      original({ ...data, ...fields }, unused, url);
      if (used) created.pending = null;
      emit();
    };
  }
  window.addEventListener("popstate", () => {
    created.pending = null;
    emit();
  });
  return created;
}

// Chỉ bọc history một lần dù module được nạp lại (HMR)
const holder = (typeof window === "undefined" ? {} : window) as { __fpRouter?: Store };
const store = (holder.__fpRouter ??= createStore());
const historyIdx = () => (window.history.state as Entry | null)?.__fpIdx ?? 0;

const subscribe = (listener: () => void) => {
  store.listeners.add(listener);
  return () => void store.listeners.delete(listener);
};

export const canGoBack = () => historyIdx() > 0;

function go(router: ReturnType<typeof useRouter>, to: string, { replace, state }: NavigateOptions) {
  const url = new URL(pageHref(to), window.location.href);
  const href = url.pathname + url.search + url.hash;
  store.pending = { to: samePage(url), state };
  if (url.href === window.location.href) store.repeat++;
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
  const repeat = useSyncExternalStore(subscribe, () => store.repeat, () => 0);
  // Đang chuyển trang thì history chưa ghi: lấy state của đích
  const state = useSyncExternalStore(
    subscribe,
    () => (store.pending && store.pending.to.split("?")[0] === pathname ? store.pending.state : (window.history.state as Entry | null)?.__fpState) ?? null,
    () => null,
  );
  const query = params?.toString() ?? "";
  const raw = typeof window === "undefined" ? "" : window.location.search;
  // Giữ nguyên cách mã hoá trên thanh địa chỉ; lúc đang chuyển trang địa chỉ chưa đổi thì lấy theo Next
  const search = new URLSearchParams(raw).toString() === query ? raw : query && `?${query}`;
  // hash đọc tại thời điểm render; cần giá trị chắc chắn mới thì đọc window.location.hash trong effect
  const hash = typeof window === "undefined" ? "" : window.location.hash;
  const key = `${pathname}?${query}#${repeat}`;
  return { pathname, search, hash, key, state };
}

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value; // địa chỉ có "%" lỗi
  }
};

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>() {
  const params = useNextParams();
  return useMemo(() => Object.fromEntries(Object.entries(params ?? {}).map(([k, v]) => [k, decode(String(v))])) as Partial<T>, [params]);
}

type SearchInit = URLSearchParams | Record<string, string>;

// Trang prerender gọi hook này phải nằm trong <Suspense>
export function useSearchParams() {
  const next = useNextSearchParams();
  const params = useMemo(() => new URLSearchParams(next.toString()), [next]);
  return [params, useSetSearchParams()] as const;
}

// Cho phần phải có sẵn trong HTML prerender (trang chủ): server và lần hydrate đầu coi như không có query,
// sau đó mới đọc địa chỉ thật. Không cần <Suspense> nên nội dung không bị thay bằng khung chờ.
export function useStaticSearchParams() {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const params = useMemo(() => new URLSearchParams(search), [search]);
  return [params, useSetSearchParams()] as const;
}

function useSetSearchParams() {
  const navigate = useNavigate();
  return useCallback(
    (init: SearchInit | ((prev: URLSearchParams) => SearchInit), options?: NavigateOptions) => {
      const value = typeof init === "function" ? init(new URLSearchParams(window.location.search)) : init;
      const query = new URLSearchParams(value).toString();
      navigate(window.location.pathname + (query && `?${query}`), options);
    },
    [navigate],
  );
}
