import { XmasHeroLights, XmasHeroTree, XmasSpark, XmasTree } from "@/shared/season/XmasArt";

// Cây thông có quà trên gò tuyết. Điện thoại/máy tính bảng: nhỏ, ở hai góc dưới (dưới hàng ô môn cuối, không che nội dung);
// từ 1280px: cây lớn nằm ngay ngoài lề cột nội dung 768px; từ 1536px: thêm một cây nhỏ ở xa hơn.
function Tree({ side, className = "", far }: { side: "l" | "r"; className?: string; far?: boolean }) {
  const pos = side === "l" ? "left-1 xl:left-auto xl:right-[calc(50%+400px)]" : "right-1 xl:right-auto xl:left-[calc(50%+400px)]";
  const farPos = side === "l" ? "2xl:right-[calc(50%+590px)]" : "2xl:left-[calc(50%+590px)]";
  return <XmasHeroTree className={`absolute bottom-1 xl:bottom-3 ${pos} ${far ? `hidden ${farPos} 2xl:block` : ""} ${className}`} />;
}

// Mùa Giáng sinh ở hero trang chủ: một "cảnh" đứng yên nằm dưới nội dung (-z-10), trải từ đỉnh hero tới hết ô chọn môn:
// nền hoàng hôn ấm, dây đèn võng nhiều màu, chấm tuyết và sao vàng, ba lớp đồi tuyết, cây thông có quà ở hai bên.
// Toàn bộ nằm tuyệt đối, không nhận thao tác, không đẩy bố cục. Chỉ ≤ 4 ngôi sao nhấp nháy rất chậm (tắt ở chế độ nhẹ, xem index.css).
export function XmasScene() {
  return (
    <div aria-hidden className="xmas-scene pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="xmas-sky absolute inset-0" />
      <div className="xmas-dots absolute inset-0" />
      <XmasHeroLights className="absolute inset-x-0 top-0" />
      <XmasSpark className="xmas-twinkle left-[6%] top-[22%] hidden h-5 w-5 lg:block" />
      <XmasSpark className="xmas-twinkle right-[7%] top-[16%] hidden h-4 w-4 lg:block [animation-delay:1.4s]" />
      <XmasSpark className="left-[10%] top-[55%] hidden h-3 w-3 opacity-80 lg:block" />
      <XmasSpark className="right-[11%] top-[50%] hidden h-3.5 w-3.5 opacity-80 lg:block" />
      <XmasSpark className="xmas-twinkle left-[17%] top-[32%] hidden h-3 w-3 xl:block [animation-delay:2.6s]" />
      <XmasSpark className="xmas-twinkle right-[18%] top-[36%] hidden h-3.5 w-3.5 xl:block [animation-delay:.7s]" />
      <svg viewBox="0 0 1440 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-16 w-full sm:h-24">
        <path className="xmas-hill-back" d="M0 48C200 18 380 20 560 44S960 70 1160 34S1360 22 1440 38V100H0Z" />
        <path className="xmas-hill-shadow" d="M0 58C240 32 420 44 640 54S1040 32 1240 44S1400 50 1440 46V100H0Z" />
        <path className="xmas-hill-mid" d="M0 62C240 36 420 48 640 58S1040 36 1240 48S1400 54 1440 50V100H0Z" />
        <path className="xmas-hill-shadow" d="M0 76C300 56 560 78 820 70S1220 54 1440 68V100H0Z" />
        <path className="xmas-hill-front" d="M0 80C300 60 560 82 820 74S1220 58 1440 72V100H0Z" />
      </svg>
      <Tree side="l" className="h-16 xl:h-72" />
      <Tree side="r" className="h-16 xl:h-64" />
      <Tree side="l" far className="h-44" />
      <Tree side="r" far className="h-48" />
    </div>
  );
}

// Lời chúc phía trên tiêu đề, nằm TUYỆT ĐỐI (không đẩy bố cục khi cờ mùa về sau lần vẽ đầu):
// khách: đè đúng chỗ dòng tên sản phẩm (dòng đó được ẩn nhưng giữ chỗ); thành viên: nằm trong khoảng đệm trên sẵn có (48/64px).
// Chữ màu thường (không dùng đỏ/xanh cho chữ), viền chuyển sắc vàng-đỏ; luôn một dòng, chữ nhỏ hơn trên điện thoại.
export function XmasGreeting({ guest }: { guest: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-x-0 flex justify-center px-4 ${guest ? "top-5 sm:top-6" : "top-6 sm:top-7"}`}>
      <p className="xmas-greeting inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 text-xs font-medium text-on-surface sm:gap-2 sm:text-sm">
        <XmasTree className="h-4 w-auto shrink-0" />
        Chúc mừng Giáng sinh, ôn thi thật vui nhé
        <span aria-hidden className="xmas-dot hidden h-2 w-2 shrink-0 rounded-full sm:block" />
      </p>
    </div>
  );
}
