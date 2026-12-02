/**
 * Kho câu hỏi theo môn. Công cụ dò câu trùng (ngoài repo) đọc tệp xuất ra và trả về tệp nhóm.
 *
 *   npm run bank -- export --out=questions.json [--new]     --new: chỉ câu chưa vào kho, kèm bản đại diện của câu cùng môn
 *   npm run bank -- apply --groups=groups.json [--answers=ai-answers.json] [--dry-run] [--report=report.json]
 *   npm run bank -- verify
 *   npm run bank -- cutover --dry-run
 *   npm run bank -- cutover --report=cutover.jsonl
 *   npm run bank -- cutover-verify --report=cutover.jsonl
 *   npm run bank -- solve-export --subject=<mã môn> --out=<tệp>     câu kho của một môn, không kèm đáp án hiện có, để model ngoài giải
 *   npm run bank -- solve-apply --file=<tệp> [--dry-run] [--report=<tệp>]     ghi đáp án đã giải: câu chắc chắn ghi đè (cả đáp án chỉnh tay), câu chưa chắc vào danh sách chờ kiểm tra
 *   npm run bank -- promote-exams     đề còn nhãn chưa có đáp án mà mọi câu đã có đáp án thì chuyển sang làm được trên web
 *   npm run bank -- release [--dry-run]     gỡ khỏi kho các đề không đạt luật (xem src/constants/question-bank.ts)
 *
 * apply chỉ ghi các bảng kho và cột exam_questions.bank_question_id; chạy lại được, không đổi đề, ảnh hay lịch sử làm bài.
 * cutover chuyển đề sang ảnh và đáp án của kho, đổi chữ cái trong lịch sử; sao lưu DB và dừng máy chủ trước khi chạy.
 * Tệp báo cáo được ghi nối (chạy lại sau khi đứt giữa chừng thì dùng lại đúng tệp đó).
 */
import fs from "node:fs/promises";
import { prisma } from "../src/configs/prisma";
import { examRepository } from "../src/repositories/exam.repository";
import { aiAnswersSchema, groupsFileSchema } from "../src/rules/requests/question-bank.request";
import { questionBankService } from "../src/services/question-bank.service";
import { questionBankSolveService, type Solved } from "../src/services/question-bank-solve.service";
import { questionBankCutoverService, type AttemptRecord } from "../src/services/question-bank-cutover.service";
import { parseArgs } from "./lib/cli-args";

const USAGE = "Cú pháp: npm run bank -- export --out=<tệp> [--new] | apply --groups=<tệp> [--answers=<tệp>] [--dry-run] [--report=<tệp>] | solve-export --subject=<mã môn> --out=<tệp> | solve-apply --file=<tệp> [--dry-run] [--report=<tệp>] | verify | cutover (--dry-run | --report=<tệp>) | cutover-verify --report=<tệp> | promote-exams | release [--dry-run]";
const readJson = async (file: string) => JSON.parse((await fs.readFile(file, "utf8")).replace(/^﻿/, ""));

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (mode === "export") {
    const out = args.get("out");
    if (!out) throw new Error(USAGE);
    const rows = await questionBankService.exportRows({ onlyNew: args.has("new") });
    await fs.writeFile(out, JSON.stringify(rows));
    const copies = rows.filter((r) => r.text).length;
    console.log(`Đã xuất ${rows.length - copies} câu${args.has("new") ? ` chưa vào kho và ${copies} bản đại diện của kho` : ""} vào ${out}`);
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
  } else if (mode === "solve-export") {
    const subject = args.get("subject"), out = args.get("out");
    if (!subject || !out) throw new Error(USAGE);
    const items = await questionBankSolveService.exportSubject(subject);
    await fs.writeFile(out, JSON.stringify(items, null, 1));
    console.log(`Đã xuất ${items.length} câu môn ${subject.toUpperCase()} vào ${out}`);
  } else if (mode === "solve-apply") {
    const file = args.get("file");
    if (!file) throw new Error(USAGE);
    const dryRun = args.has("dry-run");
    const r = await questionBankSolveService.applySolved((await readJson(file)) as Record<string, Solved>, { dryRun });
    const out = args.get("report");
    if (out) await fs.writeFile(out, JSON.stringify(r, null, 1));
    console.log(`${dryRun ? "[chạy thử, chưa ghi] " : ""}${r.total} câu: ${r.same} trùng đáp án đang có, ${r.different} khác (${r.written} đã ghi), ${r.review.length} chờ kiểm tra`);
    for (const [source, c] of Object.entries(r.byCurrentSource)) console.log(`  đáp án hiện có là ${source}: ${c.same} trùng, ${c.different} khác, ${c.review} chờ kiểm tra`);
  } else if (mode === "verify") {
    const r = await questionBankService.verify();
    console.log(`Câu thuộc diện vào kho: ${r.eligible}, đã nối: ${r.linked}, chưa nối: ${r.unlinked.length}${r.unlinked.length ? ` (${r.unlinked.slice(0, 20).join(", ")}${r.unlinked.length > 20 ? "..." : ""})` : ""}`);
    console.log(`Câu kho không còn đề nào dùng (được giữ lại): ${r.unused}`);
    console.log(`Lỗi: ${r.problems.length}`);
    for (const p of r.problems.slice(0, 50)) console.log(`  ${p}`);
    if (r.unlinked.length || r.problems.length) process.exitCode = 1;
  } else if (mode === "cutover") {
    const dryRun = args.has("dry-run");
    const out = args.get("report");
    if (!dryRun && !out) throw new Error(USAGE); // không có báo cáo thì không kiểm tra lại được
    const r = await questionBankCutoverService.cutover({ dryRun, record: async (entries) => fs.appendFile(out!, entries.map((e) => `${JSON.stringify(e)}\n`).join("")) });
    const h = r.history;
    console.log(`${dryRun ? "[chạy thử, chưa ghi] " : ""}${r.exams} đề, ${r.rows} câu chuyển sang kho, ${r.pictures} ảnh kho, ${r.explanationsDeleted} lời giải bị bỏ`);
    console.log(`Lịch sử đổi chữ cái: ${h.attempts} lượt làm, ${h.sessions} phiên đang làm, ${h.votes} bình chọn, ${h.comments} bình luận tự động, ${h.reports} báo cáo chờ duyệt`);
    console.log(`Câu kho bỏ qua vì không còn ảnh dùng được: ${r.skipped.length}${r.skipped.length ? ` (${r.skipped.slice(0, 20).map((s) => s.bankQuestionId).join(", ")})` : ""}`);
    if (r.skipped.length) process.exitCode = 1;
  } else if (mode === "promote-exams") {
    console.log(`${await examRepository.promoteAnswered(prisma)} đề đã đủ đáp án được chuyển sang làm được trên web`);
  } else if (mode === "release") {
    const r = await questionBankCutoverService.release({ dryRun: args.has("dry-run") });
    const h = r.history;
    console.log(`${r.dryRun ? "[chạy thử, chưa ghi] " : ""}${r.exams} đề ngoài luật, ${r.rows} câu gỡ khỏi kho, ${r.removedBankQuestions} câu kho không còn dùng đã xoá, ${r.explanationsDeleted} lời giải bị bỏ`);
    console.log(`Lịch sử đổi lại chữ cái: ${h.attempts} lượt làm, ${h.sessions} phiên đang làm, ${h.votes} bình chọn, ${h.comments} bình luận tự động, ${h.reports} báo cáo chờ duyệt`);
    console.log(`Câu giữ liên kết vì ảnh cũ không còn đúng: ${r.skipped.length}${r.skipped.length ? ` (${r.skipped.slice(0, 20).map((s) => s.examQuestionId).join(", ")})` : ""}`);
    if (r.skipped.length) process.exitCode = 1;
  } else if (mode === "cutover-verify") {
    const file = args.get("report");
    if (!file) throw new Error(USAGE);
    const records = (await fs.readFile(file, "utf8")).split("\n").filter(Boolean).map((line) => JSON.parse(line) as AttemptRecord);
    const problems = await questionBankCutoverService.cutoverVerify(records);
    console.log(`Lượt làm đã ghi: ${new Set(records.map((r) => r.id)).size}, khác biệt: ${problems.length}`);
    for (const p of problems.slice(0, 50)) console.log(`  ${p}`);
    if (problems.length) process.exitCode = 1;
  } else throw new Error(USAGE);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
