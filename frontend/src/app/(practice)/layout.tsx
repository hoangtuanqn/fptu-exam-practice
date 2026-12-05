import { connection } from "next/server";
import type { ReactNode } from "react";
import type { LatestExam } from "@/features/exam-store/catalog.api";
import { serverGet } from "@/shared/api/server";
import { PracticeShell } from "./PracticeShell";

export default async function Layout({ children }: { children: ReactNode }) {
  await connection();
  // Khối "Mới đăng" là phụ: API lỗi thì trang vẫn mở (không cache gì), trình duyệt tự tải lại
  const latest = await serverGet<LatestExam[]>("/catalog/latest").catch(() => undefined);
  return <PracticeShell latest={latest}>{children}</PracticeShell>;
}
