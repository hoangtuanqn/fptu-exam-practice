/**
 * Corrects questions of AI-solved exams from a manifest, on whichever database and storage the env points to.
 *
 *   npm run fix:questions -- <manifest.json> <undo.json> [--dry-run]
 *
 * manifest: [{ subject, md5, answer?, file? }]. md5 = bytes of the current picture, so one manifest works on every
 * copy of the database; file = replacement picture, relative to the manifest. Pictures are only added, never removed.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { storage } from "../src/configs/storage";
import { bankWrite } from "../src/services/question-bank-write.service";
import { hashQuestionImage } from "../src/utils/question-hash";
import { inParallel } from "./lib/in-parallel";

type Fix = { subject: string; md5: string; answer?: string; file?: string };
const md5 = (data: Buffer) => createHash("md5").update(data).digest("hex");

async function main() {
  const [manifest, undoFile, flag] = process.argv.slice(2);
  if (!manifest || !undoFile) throw new Error("Usage: npm run fix:questions -- <manifest.json> <undo.json> [--dry-run]");
  const dryRun = flag === "--dry-run";
  const fixes: Fix[] = JSON.parse(await fs.readFile(manifest, "utf8"));
  if (fixes.some((f) => f.answer && !/^[A-H]( [A-H])*$/.test(f.answer))) throw new Error("bad answer in manifest");

  const rows = await prisma.examQuestion.findMany({
    where: { exam: { subjectCode: { in: [...new Set(fixes.map((f) => f.subject))] }, kind: "FE" } },
    select: { id: true, examId: true, number: true, answer: true, imagePath: true, imageHash: true, bankQuestionId: true, exam: { select: { title: true, subjectCode: true, answerSource: true } } },
  });
  const hashes = new Map<number, string>();
  await inParallel(rows, async (r) => {
    const data = await storage.read(r.imagePath).catch(() => null);
    if (data) hashes.set(r.id, md5(data));
  });

  const undo: object[] = [];
  let answers = 0;
  let pictures = 0;
  let missing = 0;
  // one at a time: every change is saved to the undo file before the next one, and linked rows share a bank question
  for (const fix of fixes) {
    const hits = rows.filter((r) => r.exam.subjectCode === fix.subject && hashes.get(r.id) === fix.md5);
    if (!hits.length) missing++;
    const data = fix.file ? await fs.readFile(path.resolve(path.dirname(manifest), fix.file)) : null;
    for (const r of hits) {
      const where = `${r.exam.title} | Q${r.number}`;
      if (r.exam.answerSource !== "AI") {
        console.log(`  skipped (answers not from AI): ${where}`);
        continue;
      }
      const newAnswer = fix.answer && fix.answer !== r.answer ? fix.answer : null;
      const newPicture = data && r.bankQuestionId === null ? `${path.posix.dirname(r.imagePath)}/Q${r.number}-${md5(data).slice(0, 8)}.webp` : null;
      if (data && r.bankQuestionId !== null) console.log(`  picture of a bank question left alone: ${where}`);
      if (!newAnswer && !newPicture) continue;
      if (newAnswer) console.log(`  ${where}: ${r.answer} -> ${newAnswer}`);
      answers += newAnswer ? 1 : 0;
      pictures += newPicture ? 1 : 0;
      if (dryRun) continue;
      undo.push({ id: r.id, title: r.exam.title, number: r.number, answer: r.answer, imagePath: r.imagePath, imageHash: r.imageHash && Buffer.from(r.imageHash).toString("base64") });
      await fs.writeFile(undoFile, JSON.stringify(undo, null, 1));
      if (newPicture) {
        await storage.write(newPicture, data!);
        await prisma.examQuestion.update({ where: { id: r.id }, data: { imagePath: newPicture, imageHash: await hashQuestionImage(data!) } });
        // the old explanation described the broken picture
        await prisma.questionExplanation.deleteMany({ where: { examId: r.examId, questionNumber: r.number } });
      }
      if (newAnswer) await prisma.$transaction((tx) => bankWrite.setAnswer(tx, { examId: r.examId, number: r.number, answer: newAnswer }));
    }
  }
  console.log(`${dryRun ? "[dry run] " : ""}${answers} answers, ${pictures} pictures changed; ${missing} manifest entries matched no row`);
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
