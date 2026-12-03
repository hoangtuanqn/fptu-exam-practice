// Ảnh đề trả cho người xem có mã mờ của chính họ để truy ra ai làm lộ. Mỗi cặp người xem - ảnh chỉ xử lý một lần, giữ tạm trong bộ nhớ.
import { storage } from "../configs/storage";
import { env } from "../configs/env";
import { userExamRepository } from "../repositories/user-exam.repository";
import { userRepository } from "../repositories/user.repository";
import { stampImage, watermarkCode } from "../utils/watermark";

export type Viewer = { userId: string } | { guestId: string };

const CACHE_MAX_BYTES = 64 * 1024 * 1024;
const cache = new Map<string, Buffer>(); // thứ tự thêm vào = thứ tự dùng gần nhất
let cached = 0;

function remember(key: string, picture: Buffer) {
  cache.set(key, picture);
  cached += picture.length;
  for (const [oldest, value] of cache) {
    if (cached <= CACHE_MAX_BYTES) break;
    cache.delete(oldest);
    cached -= value.length;
  }
}

const keyOf = (viewer: Viewer) => ("userId" in viewer ? `u:${viewer.userId}` : `g:${viewer.guestId}`);

export const imageWatermarkService = {
  codeFor: (viewer: Viewer) => watermarkCode(keyOf(viewer), env.JWT_SECRET),

  /** Ảnh ở khoá `file` đã chèn mã của người xem. Ném lỗi khi tệp không phải ảnh đọc được. */
  async stamped(file: string, viewer: Viewer): Promise<Buffer> {
    const { mtimeMs, size } = await storage.stat(file);
    const code = this.codeFor(viewer);
    const key = `${code}|${file}|${mtimeMs}|${size}`; // ảnh thay thì khoá đổi
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
      return hit;
    }
    const picture = await stampImage(await storage.read(file), code);
    if (!cache.has(key)) remember(key, picture);
    return cache.get(key) ?? picture;
  },

  /** Tra mã in trên ảnh bị phát tán ra tài khoản hoặc mã khách. Tính lại mã của từng người, nên chỉ dùng khi điều tra. */
  async findViewer(code: string): Promise<{ userId: string; email: string } | { guestId: string } | null> {
    const wanted = code.trim().toUpperCase();
    for (const user of await userRepository.idsAndEmails()) if (this.codeFor({ userId: user.id }) === wanted) return { userId: user.id, email: user.email };
    for (const guestId of await userExamRepository.guestIds()) if (this.codeFor({ guestId }) === wanted) return { guestId };
    return null;
  },
};
