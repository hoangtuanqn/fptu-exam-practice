"use client";

import { Navigate, useLocation } from "@/shared/router";

// Đường dẫn cũ của Thư viện đề (và liên kết từ trang môn): chuyển sang Kho đề > Theo môn, giữ mã môn
export function CatalogRedirect() {
  const { search } = useLocation();
  // Lúc prerender chưa có query: chỉ chuyển trang ở trình duyệt (RequireAuth giữ khung chờ tới lúc đó)
  const subject = new URLSearchParams(search).get("subject");
  return <Navigate to={`/account/exams?tab=subject${subject ? `&subject=${encodeURIComponent(subject)}` : ""}`} replace />;
}
