import type { KeyboardEvent, MouseEvent } from "react";

// Ô/dòng môn là liên kết thật tới trang môn (cho bot và mở tab mới); bấm thường vẫn chọn môn tại chỗ.
// Dùng thẻ <a> thường chứ không dùng Link: Link nạp trước mọi trang môn đang thấy trên màn hình.
export function subjectLink(code: string, onPick: () => void) {
  return {
    href: `/mon/${encodeURIComponent(code.toLowerCase())}/`,
    draggable: false,
    onClick: (e: MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onPick();
    },
    // Thẻ <a> chỉ nhận Enter; ô trước đây là nút nên Space cũng phải chọn môn
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== " " || e.target !== e.currentTarget) return;
      e.preventDefault();
      onPick();
    },
  };
}
