import { useRef, type KeyboardEvent, type MouseEvent, type ReactNode, type TdHTMLAttributes, type ThHTMLAttributes } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PageMeta } from "@/shared/types/api";

// Bảng dữ liệu: cuộn ngang trên màn hình hẹp thay vì vỡ bố cục
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-left text-sm text-slate-700">{children}</table>
    </div>
  );
}

export const Thead = ({ children }: { children: ReactNode }) => (
  <thead className="border-b border-slate-100 bg-slate-50/50 text-xs uppercase tracking-wider text-slate-500">
    <tr>{children}</tr>
  </thead>
);

export const Th = ({ className = "", ...p }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th className={`whitespace-nowrap px-6 py-3 font-medium ${className}`} {...p} />
);

// Dòng bấm được: focus bằng Tab, Enter hoặc Space để mở (chỉ khi focus đúng dòng, không phải nút bên trong)
const onRowKey = (open: () => void) => (e: KeyboardEvent<HTMLTableRowElement>) => {
  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    open();
  }
};

export const Tr = ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
  <tr
    onClick={onClick}
    {...(onClick && { tabIndex: 0, onKeyDown: onRowKey(onClick) })}
    className={`border-b border-slate-100 last:border-0 ${onClick ? "cursor-pointer hover:bg-brand-50/40 focus-visible:bg-brand-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" : "hover:bg-slate-50/50"}`}
  >
    {children}
  </tr>
);

export const Td = ({ className = "", ...p }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={`px-6 py-3.5 align-middle ${className}`} {...p} />
);

// hrefFor: chỉ cho trang công khai, để nút là liên kết thật cho máy tìm kiếm; bấm thường vẫn đổi trang tại chỗ qua onPage
export function Pagination({ meta, onPage, hrefFor }: { meta: PageMeta; onPage: (page: number) => void; hrefFor?: (page: number) => string }) {
  const root = useRef<HTMLDivElement>(null);
  // Đổi trang thì cuộn về đầu thẻ chứa bảng: bấm "Trang sau" ở cuối bảng dài sẽ thấy ngay dòng đầu của trang mới
  const go = (page: number) => {
    onPage(page);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.current?.closest("section")?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  };
  if (meta.totalPages <= 1) {
    return <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{meta.total} kết quả</div>;
  }
  const btn =
    "panel-hit relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-surface-container-lowest text-slate-600 shadow-soft hover:bg-slate-50 disabled:opacity-40";
  const arrow = (page: number, disabled: boolean, label: string, icon: ReactNode) =>
    hrefFor && !disabled ? (
      <a
        className={btn}
        href={hrefFor(page)}
        aria-label={label}
        title={label}
        onClick={(e: MouseEvent) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // mở tab mới: để trình duyệt lo
          e.preventDefault();
          go(page);
        }}
      >
        {icon}
      </a>
    ) : (
      <button className={btn} disabled={disabled} onClick={() => go(page)} aria-label={label} title={label}>
        {icon}
      </button>
    );
  return (
    <div ref={root} className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
      <span>
        Trang {meta.page} / {meta.totalPages} · {meta.total} kết quả
      </span>
      <div className="flex gap-4">
        {arrow(meta.page - 1, meta.page <= 1, "Trang trước", <ChevronLeft size={16} />)}
        {arrow(meta.page + 1, meta.page >= meta.totalPages, "Trang sau", <ChevronRight size={16} />)}
      </div>
    </div>
  );
}
