/**
 * Báo các nhóm câu giống nhau (bảng question_groups) mà đáp án giữa các đề lệch nhau. Chỉ đọc, không ghi gì.
 * Câu bị đảo thứ tự đáp án có ảnh khác nên thường không vào cùng nhóm; nhóm lệch còn lại là nghi sai đáp án (hoặc đảo phương án mà ảnh vẫn giống).
 *
 *   npm run audit:group-answers -- --subject=PRO192
 *   npm run audit:group-answers -- --subject=PRO192 --ocr     đọc chữ từng ảnh bằng tesseract, in độ giống của chữ
 * Tuỳ chọn: --sample=5 (thay vì nhóm lệch, in 5 nhóm ngẫu nhiên bất kỳ để tự kiểm tra việc gom nhóm)  --limit=30 (số nhóm in ra)  --tesseract="đường dẫn tesseract.exe" (mặc định: lệnh tesseract, rồi thư mục cài mặc định của Windows)
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { storageDir } from "../src/configs/env";
import { subjectRepository } from "../src/repositories/subject.repository";
import { parseArgs } from "./lib/cli-args";

const args = parseArgs();
const WIN_TESSERACT = "C:\\Program Files\\Tesseract-OCR\\tesseract.exe";
const tesseract = args.get("tesseract") ?? (existsSync(WIN_TESSERACT) ? WIN_TESSERACT : "tesseract");

// "ACD", "a c d", "C A" -> "A C D"
const normalizeAnswer = (a: string) => [...new Set(a.toUpperCase().replace(/[^A-Z]/g, ""))].sort().join(" ");

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
// Jaccard trên tập từ: đủ để phân biệt "cùng câu" với "khác câu", không cần chính xác từng chữ
const similarity = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / (a.size + b.size - shared);
};
const ocr = (imagePath: string) => words(execFileSync(tesseract, [path.join(storageDir, imagePath), "stdout", "-l", "eng", "--psm", "6"], { encoding: "utf8", maxBuffer: 1 << 24 }));

async function main() {
  const ref = args.get("subject");
  if (!ref) throw new Error("Missing --subject=<code or uuid>");
  const subject = await subjectRepository.findByIdOrCode(ref);
  if (!subject) throw new Error(`Subject not found: ${ref}`);
  const limit = args.number("limit") ?? 30;

  const members = await prisma.questionGroupMember.findMany({
    where: { subjectId: subject.id },
    select: { groupId: true, question: { select: { number: true, answer: true, imagePath: true, exam: { select: { title: true } } } } },
  });
  const byGroup = new Map<number, typeof members>();
  for (const m of members) byGroup.set(m.groupId, [...(byGroup.get(m.groupId) ?? []), m]);

  const conflicts = [...byGroup].filter(([, ms]) => new Set(ms.map((m) => normalizeAnswer(m.question.answer))).size > 1);
  console.log(`${subject.code}: ${byGroup.size} nhóm, ${conflicts.length} nhóm lệch đáp án`);

  const sample = args.number("sample");
  const shown = sample ? [...byGroup].sort(() => Math.random() - 0.5).slice(0, sample) : conflicts.sort((a, b) => b[1].length - a[1].length).slice(0, limit);
  for (const [groupId, ms] of shown) {
    console.log(`\nnhóm #${groupId} (${ms.length} câu)`);
    const text = args.has("ocr") ? ms.map((m) => ocr(m.question.imagePath)) : [];
    ms.forEach((m, i) => {
      const sim = text.length ? `  chữ giống câu đầu: ${(similarity(text[0]!, text[i]!) * 100).toFixed(0)}%` : "";
      console.log(`  ${normalizeAnswer(m.question.answer).padEnd(8)} "${m.question.exam.title}" câu ${m.question.number}${sim}
           ${path.join(storageDir, m.question.imagePath)}`);
    });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
