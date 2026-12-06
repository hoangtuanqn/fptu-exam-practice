"use client";

import type { ReactNode } from "react";
import { ACCOUNT_NAV } from "@/app/accountNav";
import { UserNoticeBell } from "@/features/notifications/UserNoticeBell";
import { SemesterPromoBar } from "@/features/plan/SemesterPromoBar";
import { PanelLayout } from "@/shared/layout/PanelLayout";
import { useLocation } from "@/shared/router";

// Không hiện ưu đãi khi đang luyện câu sai (màn làm bài)
function AccountPromoBar() {
  return useLocation().pathname.startsWith("/account/review/practice") ? null : <SemesterPromoBar />;
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <PanelLayout title="Tài khoản" items={ACCOUNT_NAV} notice={<AccountPromoBar />} actions={<UserNoticeBell />} bottomNav>
      {children}
    </PanelLayout>
  );
}
