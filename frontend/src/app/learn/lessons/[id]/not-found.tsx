"use client";

import NotFoundPage from "@/app/NotFoundPage";
import { LessonPage } from "@/app/privatePages";
import { useAuth } from "@/features/auth/AuthContext";
import { PageSkeleton } from "@/shared/ui/Skeleton";

// Mã không có trong danh sách công khai: trả 404. Thành viên vẫn tải bằng quyền của mình (bản nháp của admin, bài vừa xuất bản).
export default function NotFound() {
  const { user, loading } = useAuth();
  if (loading) return <PageSkeleton />;
  return user ? <LessonPage /> : <NotFoundPage />;
}
