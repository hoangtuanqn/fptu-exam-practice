import { useEffect, useState, type CSSProperties } from "react";
import { isLiteMotion } from "./season";
import { useLocation } from "@/shared/router";
import ReindeerFlyby from "./ReindeerFlyby";

// 8 bông tuyết rải sẵn: vị trí ngang, thời gian rơi 20-30s (chậm, ít), 3 cỡ 3/4/5px, lệch pha, độ trôi ngang
const FLAKES = Array.from({ length: 8 }, (_, i) => ({
  "--x": `${(i * 37 + 11) % 100}%`,
  "--d": `${20 + ((i * 7) % 11)}s`,
  "--s": `${[3, 4, 5][i % 3]}px`,
  "--t": `-${(i * 13) % 20}s`,
  "--dx": `${((i * 23) % 80) - 40}px`,
})) as CSSProperties[];

// Lớp trang trí toàn trang (chỉ tải khi đang mùa và người dùng chưa tắt trang trí):
// - nền xanh tuyết rất nhạt ở ~320px đầu trang, nằm tuyệt đối nên không đẩy bố cục;
// - 8 bông tuyết rơi bằng CSS thuần (chỉ animate transform/opacity, một lớp riêng), tạm dừng khi tab ẩn;
// - máy yếu / tiết kiệm dữ liệu / giảm chuyển động / màn nhỏ (isLiteMotion): chỉ còn nền tĩnh, không tuyết, không tuần lộc.
// Không có ở màn làm đề và trang quản trị; giảm chuyển động, màn đang làm đề (data-no-bottom-nav) và bản in tắt bằng CSS.
export default function SeasonDecor() {
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(() => document.hidden);

  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  if (pathname.startsWith("/exam/") || pathname.startsWith("/admin")) return null;
  if (isLiteMotion()) return <div aria-hidden className="xmas-tint" />;

  return (
    <>
      <div aria-hidden className="xmas-tint" />
      <div aria-hidden className={`xmas-snow${hidden ? " is-paused" : ""}`}>
        {FLAKES.map((style, i) => (
          <i key={i} style={style} />
        ))}
      </div>
      <ReindeerFlyby />
    </>
  );
}
