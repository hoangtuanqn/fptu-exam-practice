"use client";

import { ErrorFallback } from "@/shared/ui/ErrorBoundary";

// Server dựng trang lỗi (API sập mà chưa có cache) hoặc trang vỡ khi vẽ. Nút tải lại tải cả trang nên server lấy lại dữ liệu.
export default function Error() {
  return <ErrorFallback />;
}
