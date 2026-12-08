/**
 * Answers for FE exams that have none and are not in the question bank. Local database only.
 *
 *   npm run solve:exams -- export <dir> <CODE...>              batches of distinct pictures for the solver
 *   npm run solve:exams -- review <dir> <CODE...>              batches of the unsure ones for a second solver
 *   npm run solve:exams -- apply <dir> <CODE...> [--dry-run]   write exams whose every question has an answer
 *
 * <dir>/<CODE>/ holds batch<n>.json -> out<n>.json, then rev_batch<n>.json -> rev_out<n>.json (id -> {answer, confident, docs, reason}).
 * A picture byte-identical to an answered bank picture takes that answer and is never sent to a solver.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { storage } from "../src/configs/storage";
import { bankWrite } from "../src/services/question-bank-write.service";
import { inParallel } from "./lib/in-parallel";

const BATCH = 20;
const ANSWER = /^[A-H]( [A-H])*$/;
type Solved = { answer: string; confident?: boolean; docs?: boolean; reason?: string };
type Item = { id: string; picture: string; choose: number };

const md5 = (data: Buffer) => createHash("md5").update(data).digest("hex");
const readJson = async <T>(file: string): Promise<T> => JSON.parse((await fs.readFile(file, "utf8")).replace(/^﻿/, ""));
const filesLike = async (dir: string, pattern: RegExp) => (await fs.readdir(dir)).filter((f) => pattern.test(f)).map((f) => path.join(dir, f));

/** Unanswered FE exams of the subject, each question with the md5 of its picture. */
async function examsOf(code: string) {
  const exams = await prisma.exam.findMany({
    where: { subjectCode: code, kind: "FE", answerSource: { in: ["DEFAULT", "PENDING", "FAILED"] }, questions: { some: {} } },
    orderBy: { title: "asc" },
    select: { id: true, title: true, questions: { orderBy: { number: "asc" }, select: { number: true, imagePath: true, answer: true, isReference: true } } },
  });
  const hashes = new Map<string, string>();
  await inParallel(exams.flatMap((e) => e.questions), async (q) => {
    hashes.set(q.imagePath, md5(await storage.read(q.imagePath)));
  });
  return exams.map((e) => ({ ...e, questions: e.questions.map((q) => ({ ...q, hash: hashes.get(q.imagePath)! })) }));
}

async function bankAnswers(code: string) {
  const rows = await prisma.bankQuestion.findMany({ where: { subjectCode: code, status: "OK", answer: { not: "" } }, select: { imagePath: true, answer: true } });
  const known = new Map<string, string>();
  await inParallel(rows, async (r) => {
    const data = await storage.read(r.imagePath).catch(() => null);
    if (data) known.set(md5(data), r.answer);
  });
  return known;
}

const writeBatches = async (dir: string, prefix: string, items: Item[]) => {
  for (let i = 0; i * BATCH < items.length; i++) await fs.writeFile(path.join(dir, `${prefix}${i + 1}.json`), JSON.stringify(items.slice(i * BATCH, (i + 1) * BATCH), null, 1));
  return Math.ceil(items.length / BATCH);
};

const outputs = async (dir: string, pattern: RegExp) => {
  const all: Record<string, Solved> = {};
  for (const file of await filesLike(dir, pattern)) {
    const data = await readJson<Record<string, Solved>>(file).catch(() => (console.log(`bad JSON: ${file}`), {}));
    for (const [id, s] of Object.entries(data)) if (ANSWER.test(s?.answer ?? "")) all[id] = s;
  }
  return all;
};

async function main() {
  const [mode, root, ...rest] = process.argv.slice(2);
  const dryRun = rest.includes("--dry-run");
  const codes = rest.filter((r) => !r.startsWith("--"));
  if (!root || !codes.length || !["export", "review", "apply"].includes(mode ?? "")) throw new Error("Usage: npm run solve:exams -- export|review|apply <dir> <CODE...> [--dry-run]");

  for (const code of codes) {
    const dir = path.resolve(root, code);
    await fs.mkdir(dir, { recursive: true });
    const idFile = path.join(dir, "ids.json"); // picture md5 -> solver id

    if (mode === "export") {
      if ((await filesLike(dir, /^batch\d+\.json$/)).length) throw new Error(`${dir} already has batches`);
      const [exams, known] = [await examsOf(code), await bankAnswers(code)];
      const ids: Record<string, string> = {};
      const items: Item[] = [];
      for (const q of exams.flatMap((e) => e.questions)) {
        if (q.isReference || known.has(q.hash) || ids[q.hash]) continue;
        ids[q.hash] = `q${items.length + 1}`;
        items.push({ id: ids[q.hash]!, picture: path.resolve("storage", q.imagePath).replace(/\\/g, "/"), choose: 0 });
      }
      await fs.writeFile(idFile, JSON.stringify(ids));
      const total = exams.reduce((n, e) => n + e.questions.length, 0);
      console.log(`${code}: ${exams.length} exams, ${total} questions, ${items.length} to solve in ${await writeBatches(dir, "batch", items)} batches`);
      continue;
    }

    const first = await outputs(dir, /^out\d+\.json$/);
    const batches = await filesLike(dir, /^batch\d+\.json$/);
    const items = (await Promise.all(batches.map((f) => readJson<Item[]>(f)))).flat();
    const missing = items.filter((i) => !first[i.id]);

    if (mode === "review") {
      const unsure = items.filter((i) => first[i.id] && !(first[i.id]!.confident && first[i.id]!.docs));
      console.log(`${code}: ${missing.length} without an answer, ${unsure.length} unsure in ${await writeBatches(dir, "rev_batch", unsure)} batches`);
      continue;
    }

    const second = await outputs(dir, /^rev_out\d+\.json$/);
    const solved = { ...first, ...second };
    const ids = await readJson<Record<string, string>>(idFile);
    const [exams, known] = [await examsOf(code), await bankAnswers(code)];
    const doubts: string[] = [];
    let written = 0;
    for (const exam of exams) {
      const answers: string[] = [];
      let open = 0;
      for (const q of exam.questions) {
        const s = solved[ids[q.hash] ?? ""];
        const answer = q.isReference ? q.answer : (known.get(q.hash) ?? s?.answer);
        if (answer === undefined) open++;
        else answers[q.number - 1] = answer;
        const unsure = /^(UNSURE|BROKEN)/.test(s?.reason ?? ""); // BROKEN: the picture lacks a figure or formula
        if (unsure && !known.has(q.hash)) doubts.push(`${exam.title} | Q${q.number} | ${s!.answer} | ${s!.reason}`);
      }
      // answers[i] must be question i + 1
      const complete = !open && answers.length === exam.questions.length && !answers.includes(undefined as never);
      if (!complete) {
        console.log(`  left: ${exam.title} (${open} without an answer)`);
        continue;
      }
      written++;
      if (!dryRun) await bankWrite.saveSolved(exam.id, answers, "AI", null, exam.questions.filter((q) => q.isReference).map((q) => q.number));
    }
    await fs.writeFile(path.join(dir, "doubts.txt"), doubts.join("\n"));
    console.log(`${dryRun ? "[dry run] " : ""}${code}: ${written}/${exams.length} exams written, ${doubts.length} doubtful questions in doubts.txt`);
  }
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
