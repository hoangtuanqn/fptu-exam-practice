// Copy to backend/pack.tmp.ts, run `npx tsx pack.tmp.ts <CODE>`, delete it. Lesson text without answers + question pictures.
import fs from "node:fs";
import path from "node:path";
import { prisma } from "./src/configs/prisma";
import { storageDir } from "./src/configs/env";
import { parseLessonFile } from "./src/utils/lesson";

(async () => {
  const code = process.argv[2]!.toUpperCase();
  const dir = path.join("content", "lessons", code);
  const work = "../tools/normalize/work";
  const out = path.join(work, "review");
  fs.mkdirSync(out, { recursive: true });
  const bank = new Map((await prisma.bankQuestion.findMany({ where: { subjectCode: code }, select: { matchKey: true, imagePath: true } })).map((b) => [b.matchKey, b.imagePath]));
  const key: Record<string, string> = {};
  const packs: Record<number, unknown[]> = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".md")).sort()) {
    const lesson = parseLessonFile(fs.readFileSync(path.join(dir, f), "utf8"));
    fs.writeFileSync(path.join(out, f), lesson.content);
    (packs[lesson.chapter] ??= []).push({
      lesson: f,
      questions: lesson.questions.map((q, i) => {
        const id = `${f.slice(0, 7)}-q${i + 1}`;
        key[id] = q.answer;
        return { id, image: path.join(storageDir, bank.get(q.key)!) }; // local disk storage
      }),
    });
  }
  for (const [chapter, parts] of Object.entries(packs)) fs.writeFileSync(path.join(out, `ch${chapter}.json`), JSON.stringify(parts, null, 1));
  fs.writeFileSync(path.join(work, "review-key.json"), JSON.stringify(key));
  console.log(Object.keys(key).length, "questions");
  await prisma.$disconnect();
})();
