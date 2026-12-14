/**
 * Save the text read from every question picture (tools/normalize/ocr/<thread>.json) into exam_question_texts.
 *
 *   npm run import:texts -- --dir=<ocr folder> [--dry-run]
 *
 * One row per exam question, matched by thread id and picture name. Rows whose picture is a bank picture (image_path starts
 * with "bank/") are skipped: their text lives in bank_questions. Safe to run again: it replaces the rows it writes.
 * A figure stays inside the picture, so a question with has_figure opens exam_questions.image_path.
 *
 * <ocr folder> may also hold exam folders with an ocr.json (tool-normalize-practice-fepass/exam_output, see its IMPORT.md):
 * the exam is matched by title, the question by number, and every figure file is saved to figures/.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { storage } from "../src/configs/storage";
import { parseArgs } from "./lib/cli-args";
import { type ExamOcr, numbersOf, textColumns } from "./lib/exam-ocr";

type OcrQuestion = { source: string; text: string; choose?: number | null; stem?: string[]; options?: string[]; check?: string };

const FIGURE = /see picture/i;
const keyOf = (title: string) => title.toUpperCase().replace(/[^A-Z0-9]/g, "");

async function saveFigure(file: string) {
  const bytes = await fs.readFile(file);
  const hash = createHash("sha1").update(bytes).digest("hex");
  const rel = `figures/${hash.slice(0, 2)}/${hash}.webp`;
  try {
    await storage.write(rel, bytes, { exclusive: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  return rel;
}

async function importExamFolders(files: string[], dry: boolean) {
  const exams = new Map((await prisma.exam.findMany({ select: { id: true, title: true } })).map((e) => [keyOf(e.title), e.id]));
  let written = 0, figures = 0;
  for (const file of files) {
    const data = JSON.parse(await fs.readFile(file, "utf8")) as ExamOcr;
    const id = exams.get(keyOf(data.title));
    if (!id) continue; // most folders of exam_output are not imported
    const rows = await prisma.examQuestion.findMany({ where: { examId: id }, select: { id: true, number: true, imagePath: true } });
    const numbers = numbersOf(Object.keys(data.questions));
    // shortcut: gap-filled or renumbered exams are reported, not mapped; map them when one shows up
    if (!numbers || rows.length !== numbers.size) {
      console.log(`skipped ${data.title}: ${Object.keys(data.questions).length} texts do not line up with ${rows.length} questions`);
      continue;
    }
    const byNumber = new Map(rows.map((r) => [r.number, r]));
    const items = [];
    for (const [name, q] of Object.entries(data.questions)) {
      const row = byNumber.get(numbers.get(name)!);
      if (!row || row.imagePath.startsWith("bank/")) continue;
      const { figures: own, ...columns } = textColumns(q);
      figures += own.length;
      if (own.length > 1) console.log(`${data.title} ${name}: ${own.length} figures, only the first is linked`);
      const saved = dry ? [] : await Promise.all(own.map((f) => saveFigure(path.join(path.dirname(file), f))));
      items.push({ examQuestionId: row.id, ...columns, figurePath: saved[0] ?? null });
    }
    written += items.length;
    console.log(`${data.title}: ${items.length} texts`);
    if (dry || !items.length) continue;
    await prisma.$transaction([
      prisma.examQuestionText.deleteMany({ where: { examQuestionId: { in: items.map((i) => i.examQuestionId) } } }),
      prisma.examQuestionText.createMany({ data: items }),
    ]);
  }
  console.log(`${dry ? "dry run: would write" : "wrote"} ${written} texts and ${figures} figures from exam folders`);
}

async function main() {
  const args = parseArgs();
  const dir = args.get("dir");
  if (!dir) throw new Error("Usage: npm run import:texts -- --dir=<ocr folder> [--dry-run]");
  const dry = args.has("dry-run");
  const folders = (await fs.readdir(dir, { recursive: true })).filter((f) => path.basename(f) === "ocr.json");
  if (folders.length) {
    await importExamFolders(folders.map((f) => path.join(dir, f)), dry);
    return prisma.$disconnect();
  }
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  let written = 0, figures = 0, bankRows = 0, noExam = 0, noRow = 0;

  for (const file of files) {
    const data = JSON.parse((await fs.readFile(path.join(dir, file), "utf8")).replace(/^﻿/, "")) as { thread: string; questions: Record<string, OcrQuestion> };
    const exam = await prisma.exam.findFirst({ where: { threadId: data.thread }, select: { id: true } });
    if (!exam) { noExam++; continue; }
    const rows = await prisma.examQuestion.findMany({ where: { examId: exam.id }, select: { id: true, name: true, imagePath: true } });
    const bare = (n: string) => n.replace(/\.[a-z0-9]+$/i, "");
    const rel = (r: { imagePath: string }) => r.imagePath.replace(/^exams\/[^/]+\//, "").replace(/^images\//, "");
    const byFile = new Map(rows.map((r) => [rel(r), r]));
    const byName = new Map(rows.map((r) => [bare(r.name), r]));
    const items = [];
    for (const [name, q] of Object.entries(data.questions)) {
      const row = byFile.get(name) ?? byName.get(bare(name));
      if (!row) { noRow++; continue; }
      if (row.imagePath.startsWith("bank/")) { bankRows++; continue; }
      const hasFigure = FIGURE.test(q.text);
      if (hasFigure) figures++;
      items.push({
        examQuestionId: row.id,
        text: q.text,
        stem: q.stem?.join("\n") ?? null,
        options: q.options ?? undefined,
        chooseCount: q.choose ?? null,
        hasFigure,
        source: q.source === "read" ? "READ" : "OCR",
        checkState: q.check && q.check !== "-" ? q.check.slice(0, 12) : null,
      });
    }
    written += items.length;
    if (dry || !items.length) continue;
    await prisma.$transaction([
      prisma.examQuestionText.deleteMany({ where: { examQuestionId: { in: items.map((i) => i.examQuestionId) } } }),
      prisma.examQuestionText.createMany({ data: items }),
    ]);
  }
  console.log(`${dry ? "dry run: would write" : "wrote"} ${written} texts (${figures} with a figure) from ${files.length} files | skipped: ${bankRows} bank pictures, ${noRow} pictures without a row, ${noExam} exams not in this database`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e.message); process.exit(1); });
