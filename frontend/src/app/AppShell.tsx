"use client";

import dynamic from "next/dynamic";
import { useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "@/shared/router";
import { BottomNav } from "@/shared/layout/BottomNav";
import { ScrollToTop } from "@/shared/layout/ScrollToTop";
import { ErrorBoundary } from "@/shared/ui/ErrorBoundary";
import { GoogleTagManager } from "@/shared/analytics/GoogleTagManager";
import { PresenceReporter } from "@/shared/realtime/PresenceReporter";
import { SeasonLayer } from "@/shared/season/SeasonContext";
import { watchSearchFocus } from "@/shared/utils/searchFocus";
import { GuestSync } from "@/features/guest-sync/GuestSync";
import { DailyCheckInPopup } from "@/features/check-in/DailyCheckInPopup";
import { FreeTurnNotice } from "@/features/link-reward/FreeTurnNotice";
import { SearchProvider } from "@/features/search/GlobalSearch";
import { ACCOUNT_NAV } from "./accountNav";

// Hai thành phần này đọc trình duyệt ngay lúc vẽ nên không vẽ ở server
const ChatWidget = dynamic(() => import("@/features/chat/ChatWidget"), { ssr: false });
const GradeBridgeHost = dynamic(() => import("@/features/grade/GradeBridgeHost").then((m) => m.GradeBridgeHost), { ssr: false });

if (typeof window !== "undefined") {
  watchSearchFocus();
  // PWA: chỉ đăng ký service worker ở bản build. Chunk có thể chạy sau sự kiện load nên kiểm tra cả readyState
  if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
    const register = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (document.readyState === "complete") void register();
    else window.addEventListener("load", register);
  }
}

// Phần dùng chung mọi trang. Không bọc children trong Suspense/ssr:false: trang công khai phải có nội dung ngay từ HTML của server.
export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // Trang 404 được dựng sẵn với đường dẫn "/_not-found", khác đường dẫn ở trình duyệt: thanh dưới (ẩn/hiện theo đường dẫn) chỉ vẽ sau khi hydrate
  const notFound = useSelectedLayoutSegment() === "/_not-found";
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <SearchProvider>
      <ScrollToTop />
      <GoogleTagManager />
      <GuestSync />
      <PresenceReporter />
      <GradeBridgeHost />
      <FreeTurnNotice />
      <DailyCheckInPopup />
      <ChatWidget />
      <SeasonLayer />
      {(!notFound || mounted) && <BottomNav more={ACCOUNT_NAV} />}
      <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
    </SearchProvider>
  );
}
