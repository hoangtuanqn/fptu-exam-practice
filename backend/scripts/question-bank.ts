/**
 * Kho câu hỏi theo môn. Công cụ dò câu trùng (ngoài repo) đọc tệp xuất ra và trả về tệp nhóm.
 *
 *   npm run bank -- export --out=questions.json
 *   npm run bank -- apply --groups=groups.json [--answers=ai-answers.json] [--dry-run] [--report=report.json]
 *   npm run bank -- verify
 *
 * apply chỉ ghi các bảng kho và cột exam_questions.bank_question_id; chạy lại được, không đổi đề, ảnh hay lịch sử làm bài.
 */
import fs from "node:fs/promises";
import { prisma } from "../src/configs/prisma";
import { aiAnswersSchema, groupsFileSchema } from "../src/rules/requests/question-bank.request";
import { questionBankService } from "../src/services/question-bank.service";
import { parseArgs } from "./lib/cli-args";

const USAGE = "Cú pháp: npm run bank -- export --out=<tệp> | apply --groups=<tệp> [--answers=<tệp>] [--dry-run] [--report=<tệp>] | verify";
const readJson = async (file: string) => JSON.parse((await fs.readFile(file, "utf8")).replace(/^﻿/, ""));

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (mode === "export") {
    const out = args.get("out");
    if (!out) throw new Error(USAGE);
    const rows = await questionBankService.exportRows();
    await fs.writeFile(out, JSON.stringify(rows));
    console.log(`Đã xuất ${rows.length} câu vào ${out}`);
  } else if (mode === "apply") {
    const groups = args.get("groups");
    if (!groups) throw new Error(USAGE);
    const file = groupsFileSchema.parse(await readJson(groups));
    const answers = args.get("answers");
    const dryRun = args.has("dry-run");
    const report = await questionBankService.apply(file, aiAnswersSchema.parse(answers ? await readJson(answers) : {}), { dryRun });
    const out = args.get("report");
    if (out) await fs.writeFile(out, JSON.stringify(report, null, 1));
    const why = new Map<string, number>();
    for (const s of report.skipped) why.set(s.why, (why.get(s.why) ?? 0) + 1);
    console.log(`${dryRun ? "[chạy thử, chưa ghi] " : ""}${file.groups.length} nhóm: ${report.created} câu kho mới, ${report.linked} câu của đề được nối, ${report.unchanged} nhóm không đổi, ${report.detached.length} câu bị gỡ liên kết vì ảnh hoặc môn đã đổi, ${report.needsReview.length} nhóm cần giải đáp án, ${report.skipped.length} nhóm bỏ qua${why.size ? ` (${[...why].map(([k, n]) => `${k}: ${n}`).join(", ")})` : ""}`);
  } else if (mode === "verify") {
    const r = await questionBankService.verify();
    console.log(`Câu thuộc diện vào kho: ${r.eligible}, đã nối: ${r.linked}, chưa nối: ${r.unlinked.length}${r.unlinked.length ? ` (${r.unlinked.slice(0, 20).join(", ")}${r.unlinked.length > 20 ? "..." : ""})` : ""}`);
    console.log(`Câu kho không còn đề nào dùng (được giữ lại): ${r.unused}`);
    console.log(`Lỗi: ${r.problems.length}`);
    for (const p of r.problems.slice(0, 50)) console.log(`  ${p}`);
    if (r.unlinked.length || r.problems.length) process.exitCode = 1;
  } else throw new Error(USAGE);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
