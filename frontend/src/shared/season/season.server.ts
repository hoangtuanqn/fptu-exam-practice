import "server-only";
import { serverGet } from "@/shared/api/server";
import { isXmas } from "./season";

const FORCE = process.env.NEXT_PUBLIC_SEASON;

/** Cờ mùa lúc vẽ HTML (nhớ ~60 giây, nên trang vẫn là bản tĩnh). Lỗi, quá 1,5 giây hay máy chủ cũ = tắt, không bao giờ chặn trang. */
export async function getSeasonFlag(): Promise<boolean> {
  if (FORCE === "xmas" || FORCE === "off") return isXmas(false, new Date(), FORCE);
  try {
    const r = await serverGet<{ xmas?: unknown }>("/public/season", { revalidate: 60, timeoutMs: 1500 });
    return r?.xmas === true && isXmas(true, new Date(), FORCE);
  } catch {
    return false;
  }
}
