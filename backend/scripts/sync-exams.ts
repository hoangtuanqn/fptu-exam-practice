/**
 * Chép đề thi (đề + câu hỏi + ảnh + tệp đính kèm + câu kho đang dùng) từ DB/storage này sang DB/storage khác. Không chép giải thích AI, embedding, người dùng.
 * Câu kho đích đã có (cùng môn, cùng khoá) được giữ nguyên; đề nhập vào chỉ trỏ tới.
 *
 *   npm run sync:exams -- export <thư mục> [--exclude ids.txt]   xuất mọi đề (bỏ các threadId trong ids.txt, mỗi dòng một mã) ra <thư mục>
 *   npm run sync:exams -- import <thư mục> --dry-run             chỉ in sẽ thêm / bỏ qua những đề nào
 *   npm run sync:exams -- import <thư mục>                       nhập thật (đề đã có threadId thì bỏ qua, ảnh đã có thì không ghi đè)
 *
 * Thư mục xuất gồm exams.json và files/<đường dẫn tương đối trong storage>.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { storageDir } from "../src/configs/env";
import { storage } from "../src/configs/storage";
import { reorders } from "../src/utils/bank-history";
import type { LetterMap } from "../src/utils/question-bank";
import { bundleBank, bundleQuestion, questionFromBundle, relinkMap } from "./lib/exam-bundle";
import { inParallel } from "./lib/in-parallel";

type Bundle = { exams: any[]; bankQuestions?: any[] }; // gói cũ không có bankQuestions
const keyOf = (b: { subjectCode: string; matchKey: string }) => `${b.subjectCode}/${b.matchKey}`;
const md5Of = async (key: string) => createHash("md5").update(await storage.read(key)).digest("hex");

// Chặn đường dẫn trong file JSON thoát ra ngoài thư mục gốc
const inside = (root: string, rel: string) => {
  const abs = path.resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error(`Đường dẫn không hợp lệ: ${rel}`);
  return abs;
};

async function exportExams(dir: string, excludeFile?: string) {
  const skip = new Set(excludeFile ? (await fs.readFile(excludeFile, "utf8")).split(/\s+/).filter(Boolean) : []);
  const rows = (await prisma.exam.findMany({ include: { questions: { orderBy: { number: "asc" } }, attachments: true }, orderBy: { createdAt: "asc" } })).filter((e) => !skip.has(e.threadId));
  console.log(`Xuất ${rows.length} đề (bỏ qua ${skip.size ? `${skip.size} mã trong file loại trừ` : "không loại trừ"}).`);

  // Câu kho mà các đề này đang dùng, kèm nhật ký nối của từng câu
  const linked = rows.flatMap((e) => e.questions).filter((q) => q.bankQuestionId !== null);
  const logs = new Map((await prisma.bankMergeLog.findMany({ where: { examQuestionId: { in: linked.map((q) => q.id) } } })).map((l) => [l.examQuestionId, l]));
  const banks = new Map((await prisma.bankQuestion.findMany({ where: { id: { in: [...new Set(linked.map((q) => q.bankQuestionId!))] } } })).map((b) => [b.id, b]));
  const bankRef = (q: { id: number; bankQuestionId: number | null }) => {
    const log = logs.get(q.id);
    if (!log || log.bankQuestionId !== q.bankQuestionId) return undefined;
    const bank = banks.get(log.bankQuestionId)!;
    const { oldImagePath, oldAnswer, letterMap, reason, imageMd5, appliedAt } = log;
    return { subjectCode: bank.subjectCode, matchKey: bank.matchKey, log: { oldImagePath, oldAnswer, letterMap, reason, imageMd5, appliedAt } };
  };

  const out = path.resolve(dir);
  let copied = 0;
  const missing: string[] = [];
  const rels = new Set([...rows.flatMap((e) => [...e.questions.map((q) => q.imagePath), ...e.attachments.map((a) => a.filePath)]), ...[...banks.values()].map((b) => b.imagePath)]);
  await inParallel(rels, async (rel) => {
    const dest = inside(path.join(out, "files"), rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await storage.read(rel).then((b) => fs.writeFile(dest, b)).then(() => copied++, () => missing.push(rel));
  });
  // createdById trỏ tới người dùng của máy này nên không mang theo; imageHash (Bytes) đi dạng base64
  const exams = rows.map(({ createdById, questions, ...e }) => ({ ...e, questions: questions.map((q) => ({ ...bundleQuestion(q), bank: bankRef(q) })) }));
  await fs.writeFile(path.join(out, "exams.json"), JSON.stringify({ exams, bankQuestions: [...banks.values()].map(bundleBank) } satisfies Bundle));
  console.log(`Chép ${copied} tệp vào ${out}${path.sep}files.${missing.length ? ` Thiếu ${missing.length} tệp trong storage (vẫn xuất đề): ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "..." : ""}` : ""}`);
}

async function importExams(dir: string, dry: boolean) {
  const root = path.resolve(dir);
  const { exams, bankQuestions = [] }: Bundle = JSON.parse((await fs.readFile(path.join(root, "exams.json"), "utf8")).replace(/^﻿/, ""));
  const have = new Set((await prisma.exam.findMany({ where: { threadId: { in: exams.map((e) => e.threadId) } }, select: { threadId: true } })).map((e) => e.threadId));
  const todo = exams.filter((e) => !have.has(e.threadId));
  console.log(`Trong gói ${exams.length} đề: thêm ${todo.length}, bỏ qua ${have.size} (đã có).`);
  for (const e of todo) console.log(`  + ${e.threadId}  ${String(e.questions.length).padStart(3)} câu  ${e.title}`);
  if (dry || todo.length === 0) return dry ? console.log("\n--dry-run: chưa ghi gì.") : undefined;

  const bundled = new Map(bankQuestions.map((b) => [keyOf(b), b]));
  const copyIn = async (rel: string) => {
    inside(storageDir, rel); // chặn đường dẫn lạ trong file JSON
    const data = await fs.readFile(inside(path.join(root, "files"), rel));
    await storage.write(rel, data, { exclusive: true }).catch((err: NodeJS.ErrnoException) => { if (err.code !== "EEXIST") throw err; });
  };

  // Files first, all in parallel (remote storage: one at a time takes hours); a DB error then leaves only orphan files
  await inParallel(new Set(todo.flatMap((e) => [...e.questions.map((q: any) => q.imagePath), ...e.attachments.map((a: any) => a.filePath)])), copyIn);

  let done = 0;
  let unmatched = 0;
  // shortcut: DB writes stay one exam at a time (two exams may create the same bank question), parallelize if they become the slow part
  for (const { questions, attachments, ...e } of todo) {
    // Ảnh của câu kho chưa có ở đích (ảnh đã mất ở nguồn thì bỏ qua: cutover sẽ lấy ảnh của một đề)
    for (const q of questions) {
      const bank = q.bank && bundled.get(keyOf(q.bank));
      if (bank && !(await prisma.bankQuestion.findUnique({ where: { subjectCode_matchKey: { subjectCode: bank.subjectCode, matchKey: bank.matchKey } }, select: { id: true } }))) {
        await copyIn(bank.imagePath).catch((err: NodeJS.ErrnoException) => { if (err.code !== "ENOENT") throw err; });
      }
    }
    await prisma.$transaction(async (tx) => {
      const made = await tx.exam.create({
        data: {
          ...e,
          postedAt: e.postedAt ? new Date(e.postedAt) : null,
          createdAt: new Date(e.createdAt),
          refreshedAt: e.refreshedAt ? new Date(e.refreshedAt) : null,
          questions: { create: questions.map(questionFromBundle) },
          attachments: { create: attachments.map((a: any) => ({ ...a, id: undefined, examId: undefined, createdAt: new Date(a.createdAt) })) },
        },
        include: { questions: { select: { id: true, number: true } } },
      });
      const idOf = new Map(made.questions.map((q) => [q.number, q.id]));
      for (const q of questions) {
        const source = q.bank && bundled.get(keyOf(q.bank));
        if (!source) continue;
        const { imageHash, ...fields } = source;
        const where = { subjectCode_matchKey: { subjectCode: source.subjectCode, matchKey: source.matchKey } };
        const bank = (await tx.bankQuestion.findUnique({ where })) ?? (await tx.bankQuestion.create({ data: { ...fields, imageHash: imageHash ? Buffer.from(imageHash, "base64") : null } }));
        const log = q.bank.log;
        const map = relinkMap(log.appliedAt ? null : (JSON.parse(log.letterMap) as LetterMap), source.options, bank.options as string[]);
        if (!map) {
          unmatched++;
          continue;
        }
        // "Đã chuyển đổi" chỉ còn đúng khi dòng dùng chính ảnh kho của đích với cùng thứ tự phương án; không thì để cutover làm lại
        const applied = !!log.appliedAt && q.imagePath === bank.imagePath && !reorders(map);
        const id = idOf.get(q.number)!;
        const mirror = applied && bank.status === "OK" && bank.answer;
        await tx.examQuestion.update({ where: { id }, data: { bankQuestionId: bank.id, ...(mirror && { answer: bank.answer }), ...(applied && bank.topic && { topic: bank.topic }) } });
        const data = applied
          ? { ...log, appliedAt: new Date(log.appliedAt) }
          : log.appliedAt
            ? { oldImagePath: q.imagePath, oldAnswer: q.answer, letterMap: JSON.stringify(map), reason: log.reason, imageMd5: await md5Of(q.imagePath), appliedAt: null }
            : { ...log, letterMap: JSON.stringify(map), appliedAt: null };
        await tx.bankMergeLog.upsert({ where: { examQuestionId: id }, create: { ...data, bankQuestionId: bank.id, examQuestionId: id }, update: { ...data, bankQuestionId: bank.id } });
      }
    }, { timeout: 60_000 }); // a full exam with bank links outlasts the 5s default on the server
    done++;
  }
  console.log(`\nXong: đã thêm ${done} đề.${unmatched ? ` ${unmatched} câu không nối được vào kho (phương án khác câu đã có).` : ""}`);
}

async function main() {
  const args = process.argv.slice(2);
  const [mode, dir] = args;
  const ex = args.indexOf("--exclude");
  if ((mode !== "export" && mode !== "import") || !dir) throw new Error("Cú pháp: npm run sync:exams -- export|import <thư mục> [--exclude ids.txt] [--dry-run]");
  if (mode === "export") {
    await fs.mkdir(path.resolve(dir), { recursive: true });
    await exportExams(dir, ex >= 0 ? args[ex + 1] : undefined);
  } else await importExams(dir, args.includes("--dry-run"));
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
