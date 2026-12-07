import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { isLiteMotion, isXmas, readDecor, writeDecor } from "./season";

interface SeasonApi {
  xmas: boolean;
  /** Người dùng còn bật trang trí (tuyết + đồ trang trí; nút "Trang trí Giáng sinh" ở chân trang / menu tài khoản) */
  decor: boolean;
  setDecor: (on: boolean) => void;
  /** Đang mùa và người dùng chưa tắt trang trí: điều kiện hiện mọi đồ trang trí */
  showDecor: boolean;
}

// Mặc định khi nằm ngoài provider: giao diện thường
const SeasonContext = createContext<SeasonApi>({ xmas: false, decor: false, setDecor: () => {}, showDecor: false });

const FORCE = process.env.NEXT_PUBLIC_SEASON;

export function SeasonProvider({ children, initialFlag }: { children: ReactNode; initialFlag: boolean }) {
  // Cờ mùa do server quyết định (layout đã gắn data-season vào HTML): lần vẽ đầu ở trình duyệt giống hệt server.
  // Lựa chọn "tắt trang trí" nằm ở localStorage: đọc trong layout effect, còn script ở <head> đã ẩn dải trước lần vẽ đầu
  const [decor, setDecorState] = useState(true);
  useLayoutEffect(() => setDecorState(readDecor()), []);
  const xmas = isXmas(initialFlag, new Date(), FORCE);

  // Gắn lên <html> như ThemeContext gắn data-theme; layout effect để có trước lần vẽ đầu
  // data-xmas-decor: người dùng còn bật trang trí (CSS đổi nền tối sang xanh thông chỉ khi có thuộc tính này)
  const showDecor = xmas && decor;
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (xmas) root.setAttribute("data-season", "xmas");
    else root.removeAttribute("data-season");
    if (showDecor) root.setAttribute("data-xmas-decor", "");
    else root.removeAttribute("data-xmas-decor");
    // data-xmas-lite: máy yếu hoặc muốn nhẹ, CSS tắt tuyết/tuần lộc và mọi chuyển động trang trí lặp lại (xem index.css)
    if (showDecor && isLiteMotion()) root.setAttribute("data-xmas-lite", "");
    else root.removeAttribute("data-xmas-lite");
  }, [xmas, showDecor]);

  const setDecor = useCallback((on: boolean) => {
    writeDecor(on);
    setDecorState(on);
  }, []);

  const value = useMemo(() => ({ xmas, decor, setDecor, showDecor }), [xmas, decor, setDecor, showDecor]);
  return <SeasonContext.Provider value={value}>{children}</SeasonContext.Provider>;
}

export const useSeason = () => useContext(SeasonContext);

const SeasonDecor = lazy(() => import("./SeasonDecor"));

// Gắn một lần ở App: chỉ tải code tuyết khi đang mùa và người dùng chưa tắt
export function SeasonLayer() {
  const { showDecor } = useSeason();
  // SeasonDecor đọc document/navigator lúc vẽ: chỉ vẽ sau khi đã chạy ở trình duyệt
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !showDecor) return null;
  return (
    <Suspense fallback={null}>
      <SeasonDecor />
    </Suspense>
  );
}
