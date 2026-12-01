// Dấu mờ chèn lên ảnh đề: mã của người xem, lặp chéo khắp ảnh. Chữ vẽ bằng ô vuông (không dùng font) nên máy chủ
// không cài font vẫn ra đúng.
import { createHmac } from "node:crypto";
import sharp from "sharp";

const CELL = 3; // cạnh một ô của chữ, điểm ảnh
const TILE = { width: 420, height: 220 };
const OPACITY = 0.07;

// Mỗi ký tự 5 x 7 ô, mỗi hàng một số 5 bit (bit cao ở bên trái)
const GLYPHS: Record<string, number[]> = {
  "0": [14, 17, 19, 21, 25, 17, 14], "1": [4, 12, 4, 4, 4, 4, 14], "2": [14, 17, 1, 2, 4, 8, 31], "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2], "5": [31, 16, 30, 1, 1, 17, 14], "6": [6, 8, 16, 30, 17, 17, 14], "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14], "9": [14, 17, 17, 15, 1, 2, 12], A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [28, 18, 17, 17, 17, 18, 28], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  P: [30, 17, 17, 30, 16, 16, 16], "-": [0, 0, 0, 31, 0, 0, 0],
};

/** Mã ngắn, cố định theo người xem; không đoán ngược được nếu không có khoá của máy chủ. */
export const watermarkCode = (viewerKey: string, secret: string) => `FP-${createHmac("sha256", secret).update(`watermark:${viewerKey}`).digest("hex").slice(0, 8).toUpperCase()}`;

function tileSvg(code: string, width: number, height: number) {
  let cells = "";
  [...code].forEach((char, i) => {
    GLYPHS[char]!.forEach((row, y) => {
      for (let x = 0; x < 5; x++) if (row & (16 >> x)) cells += `M${i * 6 * CELL + x * CELL} ${y * CELL}h${CELL}v${CELL}h-${CELL}z`;
    });
  });
  const textWidth = code.length * 6 * CELL;
  const place = `rotate(-24 ${TILE.width / 2} ${TILE.height / 2}) translate(${(TILE.width - textWidth) / 2} ${TILE.height / 2 - (7 * CELL) / 2})`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path transform="${place}" d="${cells}" fill="#000" fill-opacity="${OPACITY}"/></svg>`);
}

/** Ảnh đã chèn mã, cùng kích thước, dạng WebP. */
export async function stampImage(input: Buffer, code: string): Promise<Buffer> {
  const { width, height } = await sharp(input).metadata();
  const tile = tileSvg(code, Math.min(TILE.width, width!), Math.min(TILE.height, height!));
  return sharp(input).composite([{ input: tile, tile: true }]).webp({ quality: 82, effort: 2 }).toBuffer();
}
