const MAX = 150;

/** Mô tả trang lấy từ đầu bài viết markdown: bỏ tiêu đề, bảng, khối mã, hình, ký hiệu định dạng và dòng chú giải "Ký hiệu:". */
export function excerpt(markdown: string) {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*(#{1,6} |\||Ký hiệu:).*$/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(>|[-*] |\d+\. )\s*/gm, "")
    .replace(/\*\*|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length <= MAX ? text : `${text.slice(0, text.lastIndexOf(" ", MAX - 1))}…`;
}
