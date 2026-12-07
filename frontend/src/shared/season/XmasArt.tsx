import { useLocation } from "@/shared/router";
import { xmasTree } from "@/shared/ui/xmas-tree";
import { useSeason } from "./SeasonContext";

// Đồ trang trí Giáng sinh dùng chung. Tất cả chỉ để nhìn (aria-hidden, không nhận thao tác); nơi gọi tự kiểm useSeason().showDecor.

const TREE_SVG = xmasTree(0, 0, 1);

/** Cây thông nhỏ (hình ở shared/ui/xmas-tree.ts). Đặt cỡ bằng className, ví dụ "h-10 w-auto" */
export function XmasTree({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="-27 -62 54 63"
      width="54"
      height="63"
      aria-hidden
      className={`pointer-events-none select-none ${className}`}
      dangerouslySetInnerHTML={{ __html: TREE_SVG }}
    />
  );
}

/** Hộp quà nhỏ, màu lấy từ --xmas-* */
export function XmasGift({ className = "", tone = "red" }: { className?: string; tone?: "red" | "green" }) {
  const box = tone === "red" ? "var(--xmas-red)" : "var(--xmas-green)";
  const ribbon = tone === "red" ? "var(--xmas-gold)" : "var(--xmas-snow)";
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden className={`pointer-events-none select-none ${className}`}>
      <rect x="3" y="9" width="18" height="13" rx="1.5" style={{ fill: box }} />
      <rect x="2" y="6.5" width="20" height="4" rx="1" style={{ fill: box }} />
      <rect x="10.5" y="6.5" width="3" height="15.5" style={{ fill: ribbon }} />
      <path d="M12 6.5C9 2 5.5 3.5 7 6.5ZM12 6.5C15 2 18.5 3.5 17 6.5Z" style={{ fill: ribbon }} />
    </svg>
  );
}

// Bóng đèn trong một chu kỳ 128px: dây võng đều giữa các móc, bóng treo ở điểm thấp nhất. Mỗi màu một lớp lặp.
const BULBS = [
  { x: 16, tone: "red" },
  { x: 48, tone: "green" },
  { x: 80, tone: "gold" },
  { x: 112, tone: "blue" },
] as const;

/** Chuỗi đèn lặp ngang, cao 13px (dây bắt đầu ở mép trên y=0, bóng ~7x7px). Đứng yên (không nhấp nháy, không phát sáng) cho nhẹ máy */
export function XmasLights({ className = "" }: { className?: string }) {
  return (
    <svg width="100%" height="13" aria-hidden className={`block overflow-visible ${className}`}>
      <defs>
        <pattern id="xmas-wire" width="128" height="13" patternUnits="userSpaceOnUse">
          <path d="M0 .5Q16 6 32 .5Q48 6 64 .5Q80 6 96 .5Q112 6 128 .5" className="xmas-wire" fill="none" strokeWidth="1" />
        </pattern>
        {BULBS.map((b) => (
          <pattern key={b.tone} id={`xmas-bulb-${b.tone}`} width="128" height="13" patternUnits="userSpaceOnUse">
            <rect x={b.x - 1.6} y="2.6" width="3.2" height="2.2" rx=".6" className="xmas-cap" />
            <ellipse cx={b.x} cy="8.6" rx="3.6" ry="3.8" className={`xmas-bulb-${b.tone}`} />
            <ellipse cx={b.x - 1.2} cy="7.4" rx="1" ry="1.3" className="xmas-bulb-shine" />
          </pattern>
        ))}
      </defs>
      <rect width="100%" height="13" fill="url(#xmas-wire)" />
      {BULBS.map((b) => (
        <rect key={b.tone} width="100%" height="13" fill={`url(#xmas-bulb-${b.tone})`} />
      ))}
    </svg>
  );
}

/**
 * Dây đèn treo NGAY DƯỚI mép dưới thanh trên cùng (top: 100% trong header có position): không bao giờ đè logo, menu, ô tìm kiếm
 * hay nút trong header; bóng rủ ~12px xuống dải bên dưới, không nhận thao tác, nằm dưới menu/popup của header.
 * Màn làm đề: nhỏ hơn, nhạt. Không hiện ở quản trị.
 */
export function XmasGarland() {
  const { showDecor } = useSeason();
  const { pathname } = useLocation();
  if (!showDecor || pathname.startsWith("/admin")) return null;
  return (
    <div aria-hidden className="xmas-garland pointer-events-none absolute inset-x-0">
      <XmasLights />
    </div>
  );
}

// ===== Cảnh hero trang chủ (landing): cây lớn có quà dưới gốc, chuỗi đèn võng, ngôi sao lấp lánh. SVG thuần, đứng yên, không filter =====

const TIERS = ["M80 30L56 78Q80 86 104 78Z", "M80 56L42 124Q80 134 118 124Z", "M80 88L28 170Q80 182 132 170Z", "M80 124L14 208Q80 222 146 208Z"];
// [x, y, màu] bóng đèn trên các dây võng quanh cây (toạ độ đã tính theo đường cong của từng dây)
const TREE_LIGHTS: [number, number, string][] = [
  [80, 70, "#ffd54a"], [68, 116, "#ff6b5e"], [92, 116, "#6fd0ff"],
  [62, 155, "#ffd54a"], [80, 158, "#ff6b5e"], [98, 155, "#6fd0ff"],
  [51, 197, "#ff6b5e"], [70, 201, "#ffd54a"], [90, 201, "#6fd0ff"], [109, 197, "#ff6b5e"],
];
const TREE_BAUBLES: [number, number, string][] = [
  [33, 167, "#ffc83d"], [127, 167, "#e8453c"], [47, 121, "#e8453c"], [113, 121, "#4fa3e8"],
  [62, 76, "#ffc83d"], [98, 76, "#e8453c"], [22, 203, "#e8453c"], [138, 203, "#ffc83d"], [80, 187, "#4fa3e8"],
];

function Gift({ x, y, w, h, box, rib }: { x: number; y: number; w: number; h: number; box: string; rib: string }) {
  const cx = x + w / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="1.5" fill={box} />
      <rect x={x - 2} y={y - 5} width={w + 4} height="6" rx="1.5" fill={box} stroke="#000" strokeOpacity=".15" strokeWidth=".6" />
      <rect x={cx - 2} y={y - 5} width="4" height={h + 5} fill={rib} />
      <path d={`M${cx} ${y - 5}C${cx - 9} ${y - 15} ${cx - 13} ${y - 8} ${cx - 3} ${y - 5}ZM${cx} ${y - 5}C${cx + 9} ${y - 15} ${cx + 13} ${y - 8} ${cx + 3} ${y - 5}Z`} fill={rib} />
      <rect x={x} y={y} width="3" height={h} fill="#fff" opacity=".18" />
    </g>
  );
}

/** Cây thông lớn dựng trên gò tuyết, có quà dưới gốc: cỡ đặt bằng className (viewBox 160x240) */
export function XmasHeroTree({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 240" aria-hidden className={`pointer-events-none select-none ${className}`}>
      <defs>
        <linearGradient id="xh-leaf" x1="0" x2="1">
          <stop offset="0" stopColor="#4fae68" />
          <stop offset=".5" stopColor="#25803f" />
          <stop offset="1" stopColor="#135a2c" />
        </linearGradient>
        <linearGradient id="xh-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset=".55" stopColor="#04200f" stopOpacity="0" />
          <stop offset="1" stopColor="#04200f" stopOpacity=".38" />
        </linearGradient>
        <radialGradient id="xh-glow">
          <stop offset="0" stopColor="#ffe27a" stopOpacity=".75" />
          <stop offset="1" stopColor="#ffe27a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="xh-bulb">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset=".35" stopColor="#fff" stopOpacity=".35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="229" rx="76" ry="10" style={{ fill: "var(--xmas-snow)" }} />
      <ellipse cx="80" cy="233" rx="60" ry="5" style={{ fill: "var(--xmas-flake)" }} opacity=".5" />
      <rect x="72" y="205" width="16" height="22" rx="2" fill="#6b3f1d" />
      <circle cx="80" cy="24" r="26" fill="url(#xh-glow)" />
      {TIERS.map((d) => (
        <g key={d} strokeLinejoin="round">
          <path d={d} fill="url(#xh-leaf)" stroke="#0b3d1d" strokeWidth="1.2" />
          <path d={d} fill="url(#xh-shade)" />
        </g>
      ))}
      <g fill="#fff" opacity=".95">
        <ellipse cx="46" cy="119" rx="9" ry="3.4" /><ellipse cx="116" cy="121" rx="8" ry="3" />
        <ellipse cx="34" cy="165" rx="10" ry="3.6" /><ellipse cx="126" cy="166" rx="10" ry="3.4" /><ellipse cx="82" cy="177" rx="12" ry="3" />
        <ellipse cx="20" cy="202" rx="11" ry="3.8" /><ellipse cx="140" cy="203" rx="11" ry="3.8" /><ellipse cx="80" cy="82" rx="9" ry="2.6" />
        <path d="M80 30L72 44Q80 40 88 44Z" />
      </g>
      <g fill="none" stroke="#1c1c1c" strokeOpacity=".55" strokeWidth=".9">
        <path d="M63 64Q80 76 97 64" /><path d="M51 108Q80 128 109 108" /><path d="M43 146Q80 170 117 146" /><path d="M32 188Q80 216 128 188" />
      </g>
      {TREE_LIGHTS.map(([x, y, c]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="6" fill={c} opacity=".35" />
          <circle cx={x} cy={y} r="2.6" fill={c} />
          <circle cx={x} cy={y} r="2.6" fill="url(#xh-bulb)" />
        </g>
      ))}
      {TREE_BAUBLES.map(([x, y, c]) => (
        <g key={`b${x}-${y}`}>
          <circle cx={x} cy={y} r="4.2" fill={c} stroke="#000" strokeOpacity=".25" strokeWidth=".6" />
          <circle cx={x - 1.4} cy={y - 1.6} r="1.2" fill="#fff" opacity=".85" />
        </g>
      ))}
      <path d="M80 11L83.2 19.5L92.4 20L85.2 25.7L87.6 34.5L80 29.5L72.4 34.5L74.8 25.7L67.6 20L76.8 19.5Z" fill="#ffd23a" stroke="#b8790a" strokeWidth="1" strokeLinejoin="round" />
      <path d="M80 11L83.2 19.5L80 24L76.8 19.5Z" fill="#fff" opacity=".5" />
      <Gift x={8} y={207} w={30} h={20} box="#c9372f" rib="#f6c744" />
      <Gift x={122} y={210} w={26} h={17} box="#2b8a50" rib="#fff7e6" />
      <Gift x={96} y={217} w={18} h={11} box="#f0b232" rib="#c9372f" />
      <Gift x={42} y={218} w={16} h={10} box="#fff7e6" rib="#c9372f" />
    </svg>
  );
}

// Một chu kỳ 200px của dây đèn: dây võng từ (0,1) qua điều khiển (100,21) về (200,1); bóng treo tại t = .2 .4 .6 .8 (toạ độ tính sẵn)
const SWAG_BULBS: [number, number, string][] = [
  [40, 7, "#ff5a4d"], [80, 11, "#ffc83d"], [120, 11, "#3fb872"], [160, 7, "#4aa8f0"],
];

/** Dây đèn võng lớn ở đỉnh hero: bóng nhiều màu có quầng sáng tô sẵn (màu đặc mờ, không blur). Cao 32px, đứng yên */
export function XmasHeroLights({ className = "" }: { className?: string }) {
  return (
    <svg width="100%" height="32" aria-hidden className={`pointer-events-none block ${className}`}>
      <defs>
        {SWAG_BULBS.map(([x, , c]) => (
          <radialGradient key={x} id={`xhg-${x}`}>
            <stop offset="0" stopColor={c} stopOpacity=".55" />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
        <pattern id="xhl" width="200" height="32" patternUnits="userSpaceOnUse">
          <path d="M0 1Q100 21 200 1" fill="none" stroke="#5b4a3a" strokeOpacity=".7" strokeWidth="1.2" />
          {SWAG_BULBS.map(([x, y, c]) => (
            <g key={x}>
              <circle cx={x} cy={y + 6} r="13" fill={`url(#xhg-${x})`} />
              <rect x={x - 1.6} y={y - 1} width="3.2" height="3" rx=".6" fill="#6b5a48" />
              <ellipse cx={x} cy={y + 5} rx="3.4" ry="4.3" fill={c} />
              <ellipse cx={x - 1.1} cy={y + 3.8} rx="1" ry="1.4" fill="#fff" opacity=".7" />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="32" fill="url(#xhl)" />
    </svg>
  );
}

/** Ngôi sao bốn cánh vàng. Đặt vị trí/cỡ bằng className */
export function XmasSpark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-10 -10 20 20" aria-hidden className={`pointer-events-none absolute ${className}`}>
      <path d="M0-9Q1.2-1.2 9 0Q1.2 1.2 0 9Q-1.2 1.2-9 0Q-1.2-1.2 0-9Z" style={{ fill: "var(--xmas-gold)" }} />
    </svg>
  );
}
