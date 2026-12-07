"use client";

import type { ReactNode } from "react";
import { GuestPickSlot } from "@/features/landing/components/GuestPick";
import { LatestExamsSlot } from "@/features/landing/components/LatestExamsStrip";
import PracticePage from "@/features/practice/PracticePage";
import { useParams } from "@/shared/router";
import { isUuid } from "@/shared/utils/uuid";

// "/" và "/exam/:examId" dùng chung một thể hiện của trang để đổi địa chỉ không làm mất bài đang làm.
// Chỉ hai địa chỉ này nằm trong nhóm (practice); trang con khác của đề (xem trước, làm thử) đặt ngoài nhóm.
export function PracticeShell({ latest, subjects, children }: { latest: ReactNode; subjects: ReactNode; children: ReactNode }) {
  const examId = useParams().examId;
  return (
    <LatestExamsSlot.Provider value={latest}>
      <GuestPickSlot.Provider value={subjects}>
        <PracticePage examId={isUuid(examId) ? examId : undefined} />
        {children}
      </GuestPickSlot.Provider>
    </LatestExamsSlot.Provider>
  );
}
