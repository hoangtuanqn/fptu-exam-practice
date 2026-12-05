"use client";

import { ErrorFallback } from "@/shared/ui/ErrorBoundary";
import "../index.css";

// Lỗi ở layout gốc: thay cả tài liệu nên tự khai báo <html> và CSS
export default function GlobalError() {
  return (
    <html lang="vi">
      <body>
        <title>Trang gặp sự cố</title>
        <ErrorFallback />
      </body>
    </html>
  );
}
