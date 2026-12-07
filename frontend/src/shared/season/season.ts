// Giao diện theo mùa (hiện có: Giáng sinh). Mọi style mùa chỉ có hiệu lực dưới <html data-season="xmas">, nên tắt mùa là về đúng bản gốc.

// Hết mùa: từ 0h ngày 06/01/2027 (giờ máy người dùng) tự về giao diện thường dù cờ máy chủ còn bật
export const XMAS_END = new Date(2027, 0, 6);

/** Bật khi biến build ép (NEXT_PUBLIC_SEASON=xmas / off), hoặc cờ máy chủ bật và chưa tới ngày kết thúc */
export function isXmas(serverFlag: boolean, now: Date, force?: string): boolean {
  if (force === "xmas") return true;
  if (force === "off") return false;
  return serverFlag && now < XMAS_END;
}

type LiteNavigator = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

/** Máy yếu / người dùng muốn nhẹ: giảm chuyển động, tiết kiệm dữ liệu, <= 4 nhân, <= 4GB RAM hoặc màn nhỏ (< 640px). Lúc đó mùa chỉ còn trang trí đứng yên */
export function isLiteMotion(): boolean {
  const n = navigator as LiteNavigator;
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !!n.connection?.saveData ||
    (n.hardwareConcurrency ?? 8) <= 4 ||
    (n.deviceMemory ?? 8) <= 4 ||
    window.innerWidth < 640
  );
}

const DECOR_KEY = "fepass.xmasDecor"; // "off" = người dùng đã tắt trang trí (tuyết + đồ trang trí)

const get = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const set = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* trình duyệt chặn lưu trữ: chỉ áp dụng cho phiên hiện tại */
  }
};

export const readDecor = () => get(DECOR_KEY) !== "off";
export const writeDecor = (on: boolean) => set(DECOR_KEY, on ? "on" : "off");


/**
 * Chạy trong <head> trước lần vẽ đầu (chỉ chèn khi server đang mùa): server luôn vẽ bản "bật trang trí",
 * script này chỉ GỠ data-xmas-decor khi người dùng đã tắt và THÊM data-xmas-lite cho máy yếu. Giữ khớp với readDecor / isLiteMotion ở trên.
 */
export const seasonHeadScript = `try{var h=document.documentElement,n=navigator;if(localStorage.getItem("${DECOR_KEY}")==="off")h.removeAttribute("data-xmas-decor");else if(matchMedia("(prefers-reduced-motion: reduce)").matches||(n.connection&&n.connection.saveData)||(n.hardwareConcurrency||8)<=4||(n.deviceMemory||8)<=4||innerWidth<640)h.setAttribute("data-xmas-lite","")}catch(e){}`;
