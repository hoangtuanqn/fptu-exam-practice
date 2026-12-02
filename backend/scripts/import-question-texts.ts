/**
 * Save the text read from every question picture (tools/normalize/ocr/<thread>.json) into exam_question_texts.
 *
 *   npm run import:texts -- --dir=<ocr folder> [--dry-run]
 *
 * One row per exam question, matched by thread id and picture name. Rows whose picture is a bank picture (image_path starts
 * with "bank/") are skipped: their text lives in bank_questions. Safe to run again: it replaces the rows it writes.
 * A figure stays inside the picture, so a question with has_figure opens exam_questions.image_path.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { parseArgs } from "./lib/cli-args";

type OcrQuestion = { source: string; text: string; choose?: number | null; stem?: string[]; options?: string[]; check?: string };

const FIGURE = /see picture/i;

async function main() {
  const args = parseArgs();
  const dir = args.get("dir");
  if (!dir) throw new Error("Usage: npm run import:texts -- --dir=<ocr folder> [--dry-run]");
  const dry = args.has("dry-run");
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
