import { connection } from "next/server";
import type { LatestExam } from "@/features/exam-store/catalog.api";
import { LatestExamsStrip } from "@/features/landing/components/LatestExamsStrip";
import { serverGet } from "@/shared/api/server";

export default async function Latest() {
  await connection();
  // Khối phụ: API lỗi thì trang vẫn mở, trình duyệt tự tải lại
  const latest = await serverGet<LatestExam[]>("/catalog/latest").catch(() => undefined);
  return <LatestExamsStrip initial={latest} />;
}
