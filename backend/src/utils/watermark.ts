// Dấu mờ chèn lên ảnh đề: tên trang và mã của người xem, rải đều so le khắp ảnh. Chữ vẽ từ tệp phông trong dự án
// nên máy chủ không cài phông vẫn ra đúng.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import sharp from "sharp";
import { measure, textD } from "./glyph-text";

// Chạy từ src/ hay dist/ đều tới backend/assets
const FONT_FILE = path.resolve(__dirname, "../../assets/fonts/Inter-600SemiBold.ttf");
const SIZE = 22; // cỡ chữ, điểm ảnh
const ANGLE = -24;
// Xám giữa: hiện nhẹ như nhau trên nền trắng và trên hình tối (chữ đen sẽ biến mất trên hình tối)
const COLOR = "#808080";
const OPACITY = 0.16;
// Một ô lặp lại khắp ảnh, trong đó hai dấu so le: khung 1920 x 720 có khoảng chục dấu. Mỗi dấu phải nằm trọn trong ô,
// vì chữ bị cắt có thể đọc thành chữ khác (B thành F) và tra nhầm người
const TILE = { width: 640, height: 400, marks: [{ x: 160, y: 100 }, { x: 480, y: 300 }] };

let loaded: opentype.Font | undefined;
const font = () => {
  if (!loaded) {
    const file = readFileSync(FONT_FILE);
    loaded = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  }
  return loaded;
};

/** Mã ngắn, cố định theo người xem; không đoán ngược được nếu không có khoá của máy chủ. */
export const watermarkCode = (viewerKey: string, secret: string) => `FP-${createHmac("sha256", secret).update(`watermark:${viewerKey}`).digest("hex").slice(0, 8).toUpperCase()}`;

export const watermarkText = (code: string) => `fepass.top  •  ${code}`;

function drawTile(code: string) {
  const text = watermarkText(code);
  const line = textD(font(), text, SIZE, -measure(font(), text, SIZE) / 2, SIZE / 3);
  const marks = TILE.marks.map((m) => `<path transform="translate(${m.x} ${m.y}) rotate(${ANGLE})" d="${line}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.width}" height="${TILE.height}"><g fill="${COLOR}" fill-opacity="${OPACITY}">${marks}</g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

// Mỗi người xem một ô, dựng một lần; giữ vài trăm ô gần nhất (mỗi cái vài chục KB)
const TILES_KEPT = 300;
const tiles = new Map<string, Promise<Buffer>>();

function tileOf(code: string) {
  const kept = tiles.get(code);
  tiles.delete(code); // bỏ ra rồi đưa lại cuối: cái lâu không dùng bị loại trước
  const tile = kept ?? drawTile(code);
  tiles.set(code, tile);
  tile.catch(() => tiles.delete(code));
  if (tiles.size > TILES_KEPT) tiles.delete(tiles.keys().next().value!);
  return tile;
}

/** Ảnh đã chèn dấu, cùng kích thước, dạng WebP. */
export async function stampImage(input: Buffer, code: string): Promise<Buffer> {
  const { width, height } = await sharp(input).metadata();
  let tile = await tileOf(code);
  // Ảnh nhỏ hơn một ô: thu ô lại cho vừa
  const scale = Math.min(1, width! / TILE.width, height! / TILE.height);
  if (scale < 1) tile = await sharp(tile).resize(Math.max(1, Math.floor(TILE.width * scale)), Math.max(1, Math.floor(TILE.height * scale)), { fit: "fill" }).toBuffer();
  return sharp(input).composite([{ input: tile, tile: true }]).webp({ quality: 82, effort: 2 }).toBuffer();
}
