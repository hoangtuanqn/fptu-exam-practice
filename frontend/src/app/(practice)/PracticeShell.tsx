"use client";

import type { ReactNode } from "react";
import { LatestExamsSlot } from "@/features/landing/components/LatestExamsStrip";
import PracticePage from "@/features/practice/PracticePage";
import { useParams } from "@/shared/router";
import { isUuid } from "@/shared/utils/uuid";

// "/" và "/exam/:examId" dùng chung một thể hiện của trang để đổi địa chỉ không làm mất bài đang làm.
// Chỉ hai địa chỉ này nằm trong nhóm (practice); trang con khác của đề (xem trước, làm thử) đặt ngoài nhóm.
export function PracticeShell({ latest, children }: { latest: ReactNode; children: ReactNode }) {
  const examId = useParams().examId;
  return (
    <LatestExamsSlot.Provider value={latest}>
      <PracticePage examId={isUuid(examId) ? examId : undefined} />
      {children}
    </LatestExamsSlot.Provider>
  );
}
