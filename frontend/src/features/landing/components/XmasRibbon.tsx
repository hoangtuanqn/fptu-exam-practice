import { XmasTree } from "@/shared/season/XmasArt";

// Cây thông trên gò tuyết
function TreeOnMound({ className, treeClass }: { className: string; treeClass: string }) {
  return (
    <div aria-hidden className={`xmas-tree-wrap pointer-events-none absolute hidden flex-col items-center xl:flex ${className}`}>
      <XmasTree className={`relative z-[1] w-auto ${treeClass}`} />
      <div className="xmas-mound -mt-2 h-5 w-[120%] rounded-[50%]" />
    </div>
  );
}

// Mùa Giáng sinh ở hero trang chủ: đường chỉ mảnh ở mép trên (chuỗi đèn đã có ở đáy header ngay trên), hai cây thông nhỏ trên gò tuyết
// ở hai mép (chỉ từ 1280px: nằm trong lề ngoài cột nội dung 768px nên không che tiêu đề / ô chọn môn), hai lớp đồi tuyết ở mép dưới.
// Tất cả nằm tuyệt đối và đứng yên: không đẩy bố cục, không nhận thao tác, không animation.
export function XmasRibbon() {
  return (
    <>
      <div aria-hidden className="xmas-ribbon pointer-events-none absolute inset-x-0 top-0 h-0.5" />
      <TreeOnMound className="left-10 top-32 2xl:left-24" treeClass="h-40" />
      <TreeOnMound className="right-10 top-36 2xl:right-24" treeClass="h-36" />
      <div aria-hidden className="xmas-snowhill pointer-events-none absolute inset-x-0 bottom-0 h-5" />
    </>
  );
}

// Lời chúc phía trên tiêu đề, nằm TUYỆT ĐỐI (không đẩy bố cục khi cờ mùa về sau lần vẽ đầu):
// khách: đè đúng chỗ dòng tên sản phẩm (dòng đó được ẩn nhưng giữ chỗ); thành viên: nằm trong khoảng đệm trên sẵn có (48/64px).
// Chữ màu thường (không dùng đỏ/xanh cho chữ), điểm nhấn đỏ ở viền và chấm; luôn một dòng, chữ nhỏ hơn trên điện thoại.
export function XmasGreeting({ guest }: { guest: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-x-0 flex justify-center px-4 ${guest ? "top-4 sm:top-6" : "top-3 sm:top-5"}`}>
      <p className="xmas-greeting inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border-2 bg-surface-container-lowest px-3 text-xs font-medium text-on-surface sm:gap-2 sm:text-sm">
        <XmasTree className="h-4 w-auto shrink-0" />
        Chúc mừng Giáng sinh, ôn thi thật vui nhé
        <span aria-hidden className="xmas-dot hidden h-2 w-2 shrink-0 rounded-full sm:block" />
      </p>
    </div>
  );
}
