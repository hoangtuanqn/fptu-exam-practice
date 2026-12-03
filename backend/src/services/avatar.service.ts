import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { storage } from "../configs/storage";

export const avatarService = {
  // Nhận buffer ảnh thô, nén + chuyển WebP 256×256, lưu vào storage, trả về đường dẫn tương đối
  async upload(buffer: Buffer): Promise<string> {
    // Tên file ngẫu nhiên, khác nhau mỗi lần tải: file tĩnh được cache 7 ngày (immutable), và tên không chứa id người dùng
    // (ảnh đại diện hiện công khai cạnh bình luận)
    const relativePath = `avatars/${randomUUID()}.webp`;
    const image = await sharp(buffer)
      .resize(256, 256, { fit: "cover", position: "centre" })
      .webp({ quality: 80 })
      .toBuffer();
    await storage.write(relativePath, image);
    return relativePath;
  },

  // Xoá file avatar cũ (bỏ qua nếu không tồn tại)
  async remove(avatarPath: string): Promise<void> {
    await storage.remove(avatarPath);
  },
};
