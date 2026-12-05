"use client";

import type { ReactNode } from "react";
import PracticePage from "@/features/practice/PracticePage";
import { useParams } from "@/shared/router";
import { isUuid } from "@/shared/utils/uuid";

// "/" và "/exam/:examId" dùng chung một thể hiện của trang để đổi địa chỉ không làm mất bài đang làm.
// Chỉ hai địa chỉ này nằm trong nhóm (practice); trang con khác của đề (xem trước, làm thử) đặt ngoài nhóm.
export default function Layout({ children }: { children: ReactNode }) {
  const examId = useParams().examId;
  return (
    <>
      <PracticePage examId={isUuid(examId) ? examId : undefined} />
      {children}
    </>
  );
}
