import { connection } from "next/server";
import type { CatalogSubject } from "@/features/exam-store/catalog.api";
import { GuestPick } from "@/features/landing/components/GuestPick";
import { serverGet } from "@/shared/api/server";

export default async function Subjects() {
  await connection();
  // API lỗi thì trang vẫn mở, trình duyệt tự tải danh sách môn
  const subjects = await serverGet<CatalogSubject[]>("/catalog/subjects").catch(() => undefined);
  return <GuestPick initial={subjects} />;
}
