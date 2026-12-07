import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { brand } from "../../brand.config";
import { API_ORIGIN, IMP_KEY, TOKEN_KEY } from "@/shared/api/client";
import { ogBase, ogImage } from "@/shared/seo/metadata";
import { seasonHeadScript } from "@/shared/season/season";
import { getSeasonFlag } from "@/shared/season/season.server";
import { AppShell } from "./AppShell";
import { Providers } from "./providers";
import "../index.css";

// optional: font chưa kịp tải thì dùng font hệ thống, không đổi giữa chừng (tránh CLS)
const inter = Inter({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], style: ["normal", "italic"], display: "optional" });

// Áp chủ đề đã lưu trước khi trình duyệt vẽ để không bị nháy sáng/tối. Không có lựa chọn thì để CSS theo prefers-color-scheme.
const themeScript = `try{var t=localStorage.getItem("fepass.theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

// Có token thì đánh dấu trước khi vẽ: khối data-guest-only được giấu đến khi AuthProvider kiểm tra xong (không nháy bản khách)
const authedScript = `try{if(sessionStorage.getItem("${IMP_KEY}")||localStorage.getItem("${TOKEN_KEY}"))document.documentElement.setAttribute("data-authed","")}catch(e){}`;

// Không đặt canonical/og:url ở đây: trang không tự khai báo sẽ thừa hưởng và trỏ nhầm về trang chủ
export const metadata: Metadata = {
  metadataBase: brand.siteUrl ? new URL(brand.siteUrl) : undefined,
  title: brand.title,
  description: brand.description,
  // Favicon tạo từ mascot Cóc Pass bằng backend/scripts/gen-brand-assets.ts, đặt trong public/
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true },
  other: { "apple-mobile-web-app-capable": "yes" }, // Next chỉ sinh mobile-web-app-capable
  openGraph: { ...ogBase, images: [ogImage], title: brand.title, description: brand.description },
  twitter: { card: "summary_large_image", title: brand.title, description: brand.description, images: [ogImage.url] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: brand.themeColor };

// Script chạy sớm trong <head>. Server vẽ thẻ script thường (chạy trước khi vẽ trang). Khi React vẽ lại ở trình duyệt (bản dev phát lại layout)
// thì đánh dấu là dữ liệu để khỏi bị cảnh báo "script tag while rendering": script đã chạy từ HTML rồi, vẽ lại không cần chạy nữa.
function InitScript({ code }: { code: string }) {
  return <script type={typeof window === "undefined" ? undefined : "application/json"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: code }} />;
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const xmas = await getSeasonFlag();
  return (
    // suppressHydrationWarning: script ở <head> thêm data-theme, data-authed trước khi React chạy
    <html lang="vi" className={inter.className} data-season={xmas ? "xmas" : undefined} data-xmas-decor={xmas ? "" : undefined} suppressHydrationWarning>
      <head>
        {/* Mở kết nối tới API ngay khi đọc HTML, không đợi tải xong mã trang mới bắt đầu */}
        {API_ORIGIN && <link rel="preconnect" href={API_ORIGIN} crossOrigin="use-credentials" />}
        <InitScript code={themeScript} />
        <InitScript code={authedScript} />
        {xmas && <InitScript code={seasonHeadScript} />}
      </head>
      <body>
        <Providers xmas={xmas}>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
