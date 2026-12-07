"use client";

import { createContext, type ReactNode } from "react";
import { catalogApi, type CatalogSubject } from "@/features/exam-store/catalog.api";
import { PublicSubjectBrowser } from "@/features/exam-store/PublicSubjectBrowser";
import { useApi } from "@/shared/hooks/useApi";

export const GuestPickSlot = createContext<ReactNode>(null); // khối này do slot @subjects của trang chủ vẽ (đã có sẵn danh sách môn trong HTML)

// Khối chọn môn cho khách. `initial` do server lấy sẵn nên "Môn có đề sẵn" có ngay trong HTML, trình duyệt vẫn tải lại sau đó.
export function GuestPick({ initial }: { initial?: CatalogSubject[] }) {
  const subjects = useApi(() => catalogApi.subjects(), [], initial);
  return (
    <div data-guest-only>
      <PublicSubjectBrowser subjects={subjects} compact />
    </div>
  );
}
