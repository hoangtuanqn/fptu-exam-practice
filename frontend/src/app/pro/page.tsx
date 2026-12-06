import type { Metadata } from "next";
import { connection } from "next/server";
import type { PlanInfo } from "@/features/plan/plan.api";
import PlanPage from "@/features/plan/PlanPage";
import { serverGet } from "@/shared/api/server";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";

export const metadata: Metadata = pageMetadata("/pro");

export default async function Page() {
  await connection();
  // Phí mở đề chỉ là một dòng phụ: lỗi thì để trình duyệt tự lấy
  const [plan, price] = await Promise.all([serverGet<PlanInfo>("/plan"), serverGet<{ price: number }>("/crawl-jobs/price").catch(() => undefined)]);
  return (
    <>
      <Breadcrumbs items={[["Trang chủ", "/"], ["Gói Pro", "/pro"]]} />
      <PlanPage initialPlan={plan} initialPrice={price} />
    </>
  );
}
