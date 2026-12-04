/**
 * Lessons of "Hiểu Là Giải". Files live in content/lessons/<SUBJECT>/*.md (git-ignored).
 *
 *   npm run lessons -- export --subject=OSG202 --chapter=1 --out=<file>   questions of one chapter, with answers
 *   npm run lessons -- load --subject=OSG202 [--dry-run]                  write the lesson files to the database
 *
 * A lesson with an unknown, untrusted or re-answered question is skipped and reported.
 * An empty answer in the file means "still being checked": the question is practised but not marked.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { storage } from "../src/configs/storage";
import { normalizeAnswer } from "../src/utils/exam-answers";
import { figureKey, parseLessonFile } from "../src/utils/lesson";
import { parseArgs } from "./lib/cli-args";

async function exportChapter(subjectCode: string, chapter: number, out: string) {
  const title = (await prisma.subjectChapter.findFirst({ where: { subject: { code: subjectCode }, number: chapter } }))?.title;
  if (!title) throw new Error(`No chapter ${chapter} in ${subjectCode}`);
  const rows = await prisma.bankQuestion.findMany({
    where: { subjectCode, topic: title, status: "OK", answer: { not: "" } },
    orderBy: { id: "asc" },
    select: { matchKey: true, stem: true, options: true, answer: true, imagePath: true },
  });
  await fs.writeFile(out, JSON.stringify({ subjectCode, chapter, title, questions: rows.map(({ matchKey, ...r }) => ({ key: matchKey, ...r })) }, null, 1));
  console.log(`${rows.length} questions of "${title}" -> ${out}`);
}

async function load(subjectCode: string, dryRun: boolean) {
  const dir = path.join("content", "lessons", subjectCode);
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".md")).sort();
  const lessons = await Promise.all(files.map(async (file) => ({ file, ...parseLessonFile(await fs.readFile(path.join(dir, file), "utf8")) })));

  const keys = lessons.flatMap((l) => l.questions.map((q) => q.key));
  const twice = keys.filter((k, i) => keys.indexOf(k) !== i);
  if (twice.length) throw new Error(`Question in two lessons: ${[...new Set(twice)].join(", ")}`);
  const bank = new Map((await prisma.bankQuestion.findMany({ where: { subjectCode, matchKey: { in: keys } }, select: { id: true, matchKey: true, answer: true, status: true } })).map((b) => [b.matchKey, b]));

  const figures = await fs.readdir(path.join(dir, "figures")).catch(() => [] as string[]);
  const missing = lessons.flatMap((l) => [...l.content.matchAll(/\(slide:([^)]+)\)/g)].map((m) => m[1]!)).filter((f) => !figures.includes(f));
  if (missing.length) throw new Error(`Missing figures: ${missing.join(", ")}`);
  if (!dryRun) for (const f of figures) await storage.write(figureKey(subjectCode, f), await fs.readFile(path.join(dir, "figures", f)));

  let written = 0;
  for (const { file, questions, ...lesson } of lessons) {
    const bad = questions.filter((q) => {
      const b = bank.get(q.key);
      return !b || (q.answer !== "" && (b.status !== "OK" || normalizeAnswer(b.answer) !== normalizeAnswer(q.answer)));
    });
    if (bad.length) {
      console.log(`SKIPPED ${file}: unknown, unchecked or different answer for ${bad.map((q) => q.key.slice(0, 8)).join(", ")}`);
      process.exitCode = 1;
      continue;
    }
    written++;
    if (dryRun) continue;
    const ids = questions.map((q) => bank.get(q.key)!.id);
    const where = { subjectCode_chapter_slug: { subjectCode, chapter: lesson.chapter, slug: lesson.slug } };
    await prisma.$transaction(async (tx) => {
      const { id } = await tx.lesson.upsert({ where, create: { subjectCode, ...lesson }, update: lesson, select: { id: true } });
      await tx.lessonQuestion.deleteMany({ where: { OR: [{ lessonId: id }, { bankQuestionId: { in: ids } }] } });
      await tx.lessonQuestion.createMany({ data: ids.map((bankQuestionId, i) => ({ lessonId: id, bankQuestionId, position: i + 1, graded: questions[i]!.answer !== "" })) });
    });
  }
  console.log(`${dryRun ? "Would write" : "Wrote"} ${written}/${files.length} lessons`);
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  const subject = args.get("subject")?.toUpperCase();
  if (mode === "export" && subject && args.get("chapter") && args.get("out")) await exportChapter(subject, Number(args.get("chapter")), args.get("out")!);
  else if (mode === "load" && subject) await load(subject, args.has("dry-run"));
  else throw new Error("Usage: npm run lessons -- export --subject=<code> --chapter=<n> --out=<file> | load --subject=<code> [--dry-run]");
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
