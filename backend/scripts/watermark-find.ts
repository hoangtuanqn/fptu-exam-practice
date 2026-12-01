/**
 * Tra mã mờ in trên một ảnh đề bị phát tán ra người đã xem nó. Chỉ đọc.
 *
 *   npm run watermark:find -- FP-1A2B3C4D
 */
import { prisma } from "../src/configs/prisma";
import { imageWatermarkService } from "../src/services/image-watermark.service";

async function main() {
  const code = process.argv[2];
  if (!code) throw new Error("Cú pháp: npm run watermark:find -- FP-1A2B3C4D");
  const found = await imageWatermarkService.findViewer(code);
  if (!found) console.log("Không tài khoản hay khách nào có mã này (kiểm tra lại từng ký tự).");
  else if ("userId" in found) console.log(`Tài khoản ${found.email} (${found.userId})`);
  else console.log(`Khách ${found.guestId}`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
