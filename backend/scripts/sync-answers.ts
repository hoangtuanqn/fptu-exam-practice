/**
 * Copies answers of exams that are still unanswered in another database (sync-exams only adds new exams).
 *
 *   npx tsx scripts/sync-answers.ts export <file> <threadIds.txt>   on the source: answered exams among these thread ids
 *   npx tsx scripts/sync-answers.ts import <file> [--dry-run]       on the target: back the database up first
 *
 * An exam is written only when the target still has no answers for it and shows the same pictures under the same numbers.
 */
import fs from "node:fs/promises";
import { prisma } from "../src/configs/prisma";
import { bankWrite } from "../src/services/question-bank-write.service";

type Row = { number: number; imagePath: string; answer: string; isReference: boolean };
type Bundle = { threadId: string; title: string; questions: Row[] };

const UNANSWERED = ["DEFAULT", "PENDING", "FAILED"];
const questions = { orderBy: { number: "asc" }, select: { number: true, imagePath: true, answer: true, isReference: true, bankQuestionId: true } } as const;

async function exportAnswers(file: string, idFile: string) {
  const threadIds = (await fs.readFile(idFile, "utf8")).split(/\s+/).filter(Boolean);
  const exams = await prisma.exam.findMany({ where: { threadId: { in: threadIds }, answerSource: { notIn: UNANSWERED } }, select: { threadId: true, title: true, questions } });
  const bundle: Bundle[] = exams.map((e) => ({ ...e, questions: e.questions.map(({ bankQuestionId, ...q }) => q) }));
  await fs.writeFile(file, JSON.stringify(bundle));
  console.log(`${threadIds.length} thread ids asked, ${bundle.length} answered here and exported`);
}

async function importAnswers(file: string, dryRun: boolean) {
  const bundle: Bundle[] = JSON.parse(await fs.readFile(file, "utf8"));
  let written = 0;
  let linked = 0;
  for (const source of bundle) {
    const exam = await prisma.exam.findUnique({ where: { threadId: source.threadId }, select: { id: true, answerSource: true, questions } });
    const same =
      exam?.questions.length === source.questions.length &&
      source.questions.every((q, i) => q.number === i + 1 && exam.questions[i]!.number === q.number && exam.questions[i]!.imagePath === q.imagePath);
    if (!exam || !UNANSWERED.includes(exam.answerSource) || !same) {
      console.log(`  skipped: ${source.title} (${!exam ? "not found" : !same ? "questions differ" : "already answered"})`);
      continue;
    }
    written++;
    linked += exam.questions.filter((q) => q.bankQuestionId !== null).length;
    if (!dryRun) await bankWrite.saveSolved(exam.id, source.questions.map((q) => q.answer), "AI", null, source.questions.filter((q) => q.isReference).map((q) => q.number));
  }
  console.log(`${dryRun ? "[dry run] " : ""}${written}/${bundle.length} exams written, ${linked} of their questions are linked to the bank`);
}

async function main() {
  const [mode, file, arg] = process.argv.slice(2);
  if (mode === "export" && file && arg) return exportAnswers(file, arg);
  if (mode === "import" && file) return importAnswers(file, arg === "--dry-run");
  throw new Error("Usage: sync-answers.ts export <file> <threadIds.txt> | import <file> [--dry-run]");
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(); // services keep timers/queues open
  });
