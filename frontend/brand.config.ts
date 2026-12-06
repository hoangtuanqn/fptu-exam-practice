// NƠI DUY NHẤT định nghĩa tên và thông tin thương hiệu.
// Muốn đổi: sửa giá trị mặc định ở đây, hoặc đặt biến NEXT_PUBLIC_* trong frontend/.env (xem .env.example).
// File này dùng chung cho cả giao diện (src/shared/brand/brand.ts) lẫn <head> và manifest (src/app/layout.tsx, manifest.ts).

export interface Brand {
  company: string; // tên công ty, hiện ở logo, footer, tiêu đề tab
  product: string; // tên sản phẩm
  siteName: string; // tên website ngắn, dùng cho og:site_name và WebSite JSON-LD
  tagline: string; // khẩu hiệu công ty
  slogan: string; // khẩu hiệu của sản phẩm, hiện ở tiêu đề trang chủ
  description: string; // mô tả cho SEO và khi chia sẻ link
  siteUrl: string; // địa chỉ website thật (để trống nếu chưa có); dùng cho ảnh bìa khi chia sẻ
  companyUrl: string; // trang chủ công ty (tuỳ chọn); không có thì liên kết về Facebook
  facebookUrl: string; // fanpage công ty
  contactEmail: string; // email liên hệ, hiện ở các trang chính sách
  founder: string; // người sáng lập, hiện ở footer
  coFounders: string[]; // đồng sáng lập (NEXT_PUBLIC_CO_FOUNDERS, cách nhau bằng dấu phẩy)
  partnerName: string; // đối tác cung cấp kho đề
  partnerUrl: string;
  themeColor: string; // màu thanh trình duyệt trên điện thoại
  title: string; // tiêu đề tab, ghép từ product + company
}

type Env = Record<string, string | undefined>;

const DEFAULTS = {
  company: "MST Software",
  product: "Luyện thi FE FPTU",
  siteName: "FEPass",
  tagline: "MMO Solution",
  slogan: "Hành trình đi đến điểm 10.",
  description: "Luyện thi FE FPTU: đề thi theo môn có đáp án AI, giải thích từng câu, chấm điểm thang 10. Cài tiện ích Chrome để đồng bộ điểm FAP. Đăng ký tặng credit.",
  siteUrl: "",
  companyUrl: "",
  facebookUrl: "https://facebook.com/mstsoftware.vn",
  contactEmail: "info@mstsoftware.vn",
  founder: "Phạm Hoàng Tuấn",
  coFounders: "Vũ Việt Quang, Mai Trung Hậu",
  partnerName: "FuOverflow",
  partnerUrl: "https://fuoverflow.com",
  themeColor: "#3f2606",
};

export function loadBrand(env: Env): Brand {
  const pick = (key: string, fallback: string) => env[key]?.trim() || fallback;

  const company = pick("NEXT_PUBLIC_COMPANY_NAME", DEFAULTS.company);
  const product = pick("NEXT_PUBLIC_APP_NAME", DEFAULTS.product);
  return {
    company,
    product,
    siteName: pick("NEXT_PUBLIC_SITE_NAME", DEFAULTS.siteName),
    tagline: pick("NEXT_PUBLIC_APP_TAGLINE", DEFAULTS.tagline),
    slogan: pick("NEXT_PUBLIC_APP_SLOGAN", DEFAULTS.slogan),
    description: pick("NEXT_PUBLIC_APP_DESCRIPTION", DEFAULTS.description),
    siteUrl: pick("NEXT_PUBLIC_SITE_URL", DEFAULTS.siteUrl).replace(/\/$/, ""),
    companyUrl: pick("NEXT_PUBLIC_COMPANY_URL", DEFAULTS.companyUrl),
    facebookUrl: pick("NEXT_PUBLIC_FACEBOOK_URL", DEFAULTS.facebookUrl),
    contactEmail: pick("NEXT_PUBLIC_CONTACT_EMAIL", DEFAULTS.contactEmail),
    founder: pick("NEXT_PUBLIC_FOUNDER", DEFAULTS.founder),
    coFounders: pick("NEXT_PUBLIC_CO_FOUNDERS", DEFAULTS.coFounders)
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean),
    partnerName: pick("NEXT_PUBLIC_PARTNER_NAME", DEFAULTS.partnerName),
    partnerUrl: pick("NEXT_PUBLIC_PARTNER_URL", DEFAULTS.partnerUrl),
    themeColor: pick("NEXT_PUBLIC_THEME_COLOR", DEFAULTS.themeColor),
    title: `${product} | ${company}`,
  };
}

// Next chỉ chèn giá trị NEXT_PUBLIC_* khi từng biến được viết đầy đủ tên, không đưa cả process.env vào được
export const brand = loadBrand({
  NEXT_PUBLIC_COMPANY_NAME: process.env.NEXT_PUBLIC_COMPANY_NAME,
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_SITE_NAME: process.env.NEXT_PUBLIC_SITE_NAME,
  NEXT_PUBLIC_APP_TAGLINE: process.env.NEXT_PUBLIC_APP_TAGLINE,
  NEXT_PUBLIC_APP_SLOGAN: process.env.NEXT_PUBLIC_APP_SLOGAN,
  NEXT_PUBLIC_APP_DESCRIPTION: process.env.NEXT_PUBLIC_APP_DESCRIPTION,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_COMPANY_URL: process.env.NEXT_PUBLIC_COMPANY_URL,
  NEXT_PUBLIC_FACEBOOK_URL: process.env.NEXT_PUBLIC_FACEBOOK_URL,
  NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
  NEXT_PUBLIC_FOUNDER: process.env.NEXT_PUBLIC_FOUNDER,
  NEXT_PUBLIC_CO_FOUNDERS: process.env.NEXT_PUBLIC_CO_FOUNDERS,
  NEXT_PUBLIC_PARTNER_NAME: process.env.NEXT_PUBLIC_PARTNER_NAME,
  NEXT_PUBLIC_PARTNER_URL: process.env.NEXT_PUBLIC_PARTNER_URL,
  NEXT_PUBLIC_THEME_COLOR: process.env.NEXT_PUBLIC_THEME_COLOR,
});
