import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { brand } from "../../brand.config";
import "../index.css";

// optional: font chưa kịp tải thì dùng font hệ thống, không đổi giữa chừng (tránh CLS)
const inter = Inter({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], style: ["normal", "italic"], display: "optional" });

// Áp chủ đề đã lưu trước khi trình duyệt vẽ để không bị nháy sáng/tối. Không có lựa chọn thì để CSS theo prefers-color-scheme.
const themeScript = `try{var t=localStorage.getItem("fepass.theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

const home = brand.siteUrl ? `${brand.siteUrl}/` : undefined;
// Đổi ?v= khi thay ảnh để Facebook/Zalo nạp lại ảnh mới thay vì ảnh đã cache
const ogImage = { url: `${brand.siteUrl}/og-cover.jpg?v=5`, width: 1200, height: 630, alt: `${brand.product}: đề thi FE từ kho ${brand.partnerName}, có đáp án, chấm điểm thang 10` };

export const metadata: Metadata = {
  metadataBase: home ? new URL(home) : undefined,
  title: brand.title,
  description: brand.description,
  alternates: { canonical: home },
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
  openGraph: { type: "website", locale: "vi_VN", url: home, siteName: brand.company, title: brand.title, description: brand.description, images: [ogImage] },
  twitter: { card: "summary_large_image", title: brand.title, description: brand.description, images: [ogImage.url] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: brand.themeColor };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: script chủ đề thêm data-theme trước khi React chạy
    <html lang="vi" className={inter.className} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
