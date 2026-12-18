/**
 * Import normalized exam folders (<root>/<subject folder>/<exam>/images/Q<n>.webp) that are not in the system yet.
 *
 *   npm run import:exam-folders -- <root>           print the plan, write nothing
 *   npm run import:exam-folders -- <root> --apply   import
 *
 * Same code path as the admin upload; an existing title is never overwritten and nothing joins the question bank.
 * A missing Q<n> is filled with a copy of a bank picture of the same subject; with too few, the rest is renumbered.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/configs/prisma";
import { storage } from "../src/configs/storage";
import { uploadExamBody } from "../src/rules/requests/exam-upload.request";
import { adminExamUploadService } from "../src/services/admin.exam-upload.service";
import { hammingWithin, hashQuestionImage, toWords } from "../src/utils/question-hash";
import { examTitleOf, isSkippedExam } from "./lib/exam-folder-name";
import { fillGaps } from "./lib/exam-gaps";
import { inParallel } from "./lib/in-parallel";

const md5 = (data: Buffer) => createHash("md5").update(data).digest("hex");
const keyOf = (title: string) => title.toUpperCase().replace(/[^A-Z0-9]/g, "");
const dirsOf = async (dir: string) => (await fs.readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
// Pictures already in the system under another title: same exam, do not import twice
const SAME_EXAM_RATIO = 0.9;
// Fewer pictures than this is a broken download, not an exam (the shortest real papers have 10)
const MIN_PICTURES = 10;

// Picture fingerprints this close may be the same question: never put one in an exam twice (wide on purpose)
const SAME_QUESTION_BITS = 160;

const wordsOf = async (data: Buffer) => {
  const hash = await hashQuestionImage(data);
  return hash && toWords(hash);
};

/** Up to `count` bank pictures of the subject that look like none of the exam's own pictures; the order is fixed per title. */
async function bankFillers(code: string, title: string, own: Buffer[], count: number) {
  const rows = await prisma.bankQuestion.findMany({ where: { subjectCode: code, status: "OK", answer: { not: "" } }, select: { id: true, imagePath: true } });
  const seed = (id: number) => md5(Buffer.from(`${title}/${id}`));
  rows.sort((a, b) => seed(a.id).localeCompare(seed(b.id)));
  const taken = (await Promise.all(own.map(wordsOf))).filter((w) => w !== null);
  const picked: { id: number; data: Buffer }[] = [];
  for (const row of rows) {
    if (picked.length === count) break;
    const data = await storage.read(row.imagePath).catch(() => null);
    const words = data && (await wordsOf(data));
    if (!words || taken.some((t) => hammingWithin(t, words, SAME_QUESTION_BITS) <= SAME_QUESTION_BITS)) continue;
    taken.push(words);
    picked.push({ id: row.id, data: data! });
  }
  return picked;
}

type Item = { folder: string; title: string; code: string; files: string[]; hashes: string[] };

async function main() {
  const [root, flag] = process.argv.slice(2);
  if (!root) throw new Error("Usage: npm run import:exam-folders -- <root> [--apply]");

  const exams = await prisma.exam.findMany({ select: { title: true, subjectCode: true } });
  const have = new Set(exams.map((e) => keyOf(e.title)));
  // Code in the title spelled the way most existing titles spell it ("WED201c", not "WED201C")
  const titleSpelling = new Map<string, Map<string, number>>();
  for (const { title } of exams) {
    const c = title.split(/[\s_-]/)[0]!;
    const m = titleSpelling.get(c.toUpperCase()) ?? new Map<string, number>();
    titleSpelling.set(c.toUpperCase(), m.set(c, (m.get(c) ?? 0) + 1));
  }
  const spelled = (code: string) => [...(titleSpelling.get(code.toUpperCase()) ?? [[code, 0] as [string, number]])].sort((a, b) => b[1] - a[1])[0]![0];

  const todo: Item[] = [];
  const skipped: string[] = [];
  const titles = new Set<string>();
  for (const subject of await dirsOf(root)) {
    for (const folder of await dirsOf(path.join(root, subject))) {
      const named = examTitleOf(folder);
      // Already imported under the folder name or the standard name
      if (have.has(keyOf(folder)) || (named && have.has(keyOf(named.title)))) continue;
      if (isSkippedExam(folder)) skipped.push(`${folder}: quiz/PE`);
      else if (!named) skipped.push(`${folder}: name not understood`);
      else {
        const code = spelled(named.code);
        const title = code + named.title.slice(named.code.length);
        if (titles.has(keyOf(title))) {
          skipped.push(`${folder}: two folders give the title "${title}"`);
          continue;
        }
        titles.add(keyOf(title));
        const dir = path.join(root, subject, folder, "images");
        const files = (await fs.readdir(dir)).filter((f) => /\.webp$/i.test(f)).map((f) => path.join(dir, f));
        if (files.length < MIN_PICTURES) {
          skipped.push(`${folder}: only ${files.length} pictures`);
          continue;
        }
        const hashes = await Promise.all(files.map(async (f) => md5(await fs.readFile(f))));
        todo.push({ folder, title, code, files, hashes });
      }
    }
  }

  const wanted = new Set(todo.flatMap((t) => t.hashes));
  const owners = new Map<string, Set<string>>(); // picture md5 -> titles that show it
  const rows = await prisma.examQuestion.findMany({
    // Sibling codes share papers (PRJ301 / PRJ302), so compare within the letter prefix, not the exact code
    // One join with OR inside: an OR per relation filter adds a join each and MySQL stops at 61
    where: { exam: { OR: [...new Set(todo.map((t) => t.code.slice(0, 3)))].map((p) => ({ subjectCode: { startsWith: p } })) } },
    select: { imagePath: true, sourceImage: true, exam: { select: { title: true } } },
  });
  await inParallel(rows, async (row) => {
    for (const key of new Set([row.imagePath, row.sourceImage].filter(Boolean) as string[])) {
      const hash = await storage.read(key).then(md5, () => null);
      if (hash && wanted.has(hash)) owners.set(hash, (owners.get(hash) ?? new Set()).add(row.exam.title));
    }
  });
  const fresh = todo.filter((t) => {
    const shared = new Map<string, number>();
    for (const h of t.hashes) for (const title of owners.get(h) ?? []) shared.set(title, (shared.get(title) ?? 0) + 1);
    const top = [...shared].sort((a, b) => b[1] - a[1])[0];
    if (!top || top[1] < t.hashes.length * SAME_EXAM_RATIO) {
      // Later folders are compared with this one too: two new folders can hold the same exam
      for (const h of t.hashes) owners.set(h, (owners.get(h) ?? new Set()).add(t.title));
      return true;
    }
    skipped.push(`${t.folder}: ${top[1]}/${t.hashes.length} pictures already in "${top[0]}"`);
    return false;
  });

  for (const t of fresh) console.log(`+ ${t.title}  (${t.files.length} q)${t.title === t.folder ? "" : `  <- ${t.folder}`}`);
  for (const s of skipped) console.log(`- ${s}`);
  console.log(`\nTo import: ${fresh.length}. Skipped: ${skipped.length}.`);
  if (flag !== "--apply") return console.log("Dry run, nothing written.");

  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!admin) throw new Error("No admin account in this database");
  let done = 0;
  // Every new exam gets its own thread id, so uploads never conflict; the low limit bounds memory and DB connections
  await inParallel(fresh, async (t) => {
    try {
      const body = uploadExamBody.parse({ title: t.title, subjectCode: t.code, kind: "FE" });
      const own = await Promise.all(t.files.map(async (f) => ({ originalname: path.basename(f), buffer: await fs.readFile(f) })));
      const { files, filled, renumbered } = await fillGaps(own, (n) => bankFillers(body.subjectCode, t.title, own.map((f) => f.buffer), n));
      if (filled.length) console.log(`FILLED ${t.title}: ${filled.map((f) => `Q${f.number}=bank ${f.id}`).join(", ")}`);
      if (renumbered) console.log(`RENUMBERED ${t.title}: number gaps closed, now ${files.length} q`);
      await adminExamUploadService.create(admin.id, body, files);
      done++;
    } catch (err) {
      console.error(`FAILED ${t.title}: ${err instanceof Error ? err.message : err}`);
      process.exitCode = 1;
    }
  }, 8);
  console.log(`\nImported ${done}/${fresh.length}.`);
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
