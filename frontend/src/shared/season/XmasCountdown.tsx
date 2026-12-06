import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { useLocation } from "@/shared/router";
import { XmasGift, XmasTree } from "./XmasArt";
import { useSeason } from "./SeasonContext";
import { countdownParts } from "./countdown";
import { readCountdownClosed, writeCountdownClosed } from "./season";

const two = (n: number) => String(n).padStart(2, "0");

function Flake({ className }: { className: string }) {
  return (
    <svg viewBox="-6 -6 12 12" aria-hidden className={`pointer-events-none absolute text-white ${className}`}>
      <path d="M0-5.5V5.5M-4.8-2.75L4.8 2.75M-4.8 2.75L4.8-2.75" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <div aria-hidden className="relative w-[58px] overflow-hidden rounded-lg bg-[#fffaf5] shadow-[0_3px_8px_rgba(0,0,0,.3)] sm:w-[84px] sm:rounded-xl">
      <div className="h-1.5 bg-[#1b5e20] sm:h-2" />
      <svg viewBox="0 0 24 10" className="absolute left-1/2 top-0 h-2.5 w-6 -translate-x-1/2 sm:h-3 sm:w-7">
        <path d="M12 9C8 9 3 7 3 3.5 3 1 7 1 12 8ZM12 9C16 9 21 7 21 3.5 21 1 17 1 12 8Z" fill="#f9a825" />
        <circle cx="12" cy="7" r="2" fill="#e08e0b" />
      </svg>
      <div className="pb-1.5 pt-0.5 text-center sm:pb-2.5 sm:pt-1.5">
        <div className="text-[26px] font-extrabold leading-none tabular-nums text-[#c62828] sm:text-[40px]">{two(value)}</div>
        <div className="mt-1 text-[9px] font-bold uppercase tracking-wide text-[#1b5e20] sm:mt-1.5 sm:text-xs">{label}</div>
      </div>
    </div>
  );
}

/**
 * Dải đếm ngược Giáng sinh ngay dưới header (đặt một dòng sau mỗi header). Chỉ để trang trí: nằm trong luồng với chiều cao cố định
 * (không xô bố cục), chỉ hiện khi đang mùa + còn bật trang trí + chưa tới 0h 25/12 + chưa đóng trong năm nay.
 * Server không vẽ dải này (cờ mùa đọc ở trình duyệt trước lần vẽ đầu). Một interval 1 giây, tạm dừng khi tab ẩn. Không có animation.
 */
export function XmasCountdown() {
  const { showDecor } = useSeason();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState<boolean | null>(null); // null = chưa đọc bộ nhớ
  const [now, setNow] = useState(() => new Date());

  useLayoutEffect(() => setClosed(readCountdownClosed(new Date().getFullYear())), []);

  const active = showDecor && closed === false;
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => clearInterval(timer);
    const start = () => {
      stop();
      setNow(new Date());
      timer = setInterval(() => setNow(new Date()), 1000);
    };
    const onVisible = () => (document.hidden ? stop() : start());
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active]);

  const parts = countdownParts(now);
  // Câu đọc cho trình đọc màn hình: chỉ đổi theo phút
  const minute = Math.floor(now.getTime() / 60000);
  const spoken = useMemo(() => {
    const p = countdownParts(new Date(minute * 60000));
    return p && `Còn ${p.days} ngày ${p.hours} giờ ${p.minutes} phút ${p.seconds} giây đến Giáng sinh`;
  }, [minute]);

  if (!active || !parts || pathname.startsWith("/exam/") || pathname.startsWith("/admin")) return null;

  return (
    <section aria-label="Đếm ngược Giáng sinh" className="xmas-cd relative h-[124px] w-full shrink-0 overflow-hidden text-white sm:h-[150px] print:hidden">
      <Flake className="left-[6%] top-5 h-4 w-4 opacity-30" />
      <Flake className="left-[33%] top-9 h-3 w-3 opacity-25 max-sm:hidden" />
      <Flake className="left-[58%] top-6 h-5 w-5 opacity-25 max-sm:hidden" />
      <Flake className="bottom-8 left-[44%] h-3.5 w-3.5 opacity-25" />
      <Flake className="right-[12%] top-8 h-4 w-4 opacity-30" />
      <Flake className="bottom-9 right-[27%] h-3 w-3 opacity-25 max-sm:hidden" />
      <div aria-hidden className="pointer-events-none absolute -right-4 bottom-0 top-3 hidden items-end opacity-60 lg:flex">
        <XmasTree className="h-40 w-auto" />
      </div>

      <div className="relative mx-auto flex h-full max-w-6xl flex-col items-center justify-center gap-2 px-4 pb-3 pt-5 sm:flex-row sm:justify-between sm:gap-6 sm:px-10 sm:pt-4">
        <div className="flex min-w-0 items-center gap-4">
          <div aria-hidden className="relative hidden shrink-0 sm:block">
            <XmasTree className="h-24 w-auto" />
            <XmasGift className="absolute -bottom-1 -left-3 h-7 w-7" />
            <XmasGift tone="green" className="absolute -bottom-1 -right-3 h-6 w-6" />
          </div>
          <div className="min-w-0 text-center sm:text-left">
            <p className="hidden text-xs font-bold uppercase tracking-widest text-[#ffd54f] sm:block">Mùa Giáng sinh {now.getFullYear()}</p>
            <p className="text-base font-bold leading-tight sm:mt-0.5 sm:text-3xl">Đếm ngược tới Giáng sinh</p>
            <p className="mt-1 hidden text-sm text-white/90 lg:block">Chúng mình chúc bạn một mùa Noel thật ấm áp và bình an.</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2 sm:gap-3">
          <Tile value={parts.days} label="Ngày" />
          <Tile value={parts.hours} label="Giờ" />
          <Tile value={parts.minutes} label="Phút" />
          <Tile value={parts.seconds} label="Giây" />
        </div>
      </div>

      <p className="sr-only">{spoken}</p>
      <div aria-hidden className="xmas-snowhill pointer-events-none absolute inset-x-0 bottom-0 h-3 sm:h-5" />
      <button
        type="button"
        aria-label="Đóng"
        onClick={() => {
          writeCountdownClosed(new Date().getFullYear());
          setClosed(true);
        }}
        className="absolute right-1 top-1 z-[1] flex h-10 w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
      >
        <X size={18} />
      </button>
    </section>
  );
}
