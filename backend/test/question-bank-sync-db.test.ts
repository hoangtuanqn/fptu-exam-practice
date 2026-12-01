import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Chép đề giữa HAI database dùng một lần (TEST_DB=1) bằng chính lệnh sync:exams: liên kết kho đi theo khoá câu, không theo id.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-sync-"));
const BUNDLE = path.join(TMP, "bundle");
const BACKEND = path.resolve(__dirname, "..");

interface Side {
  db: ThrowawayDb;
  url: string;
  storage: string;
  prisma: PrismaClient;
}

describe("question bank in exam sync (two throwaway MySQL databases)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let source: Side;
  let target: Side;
  const sides: Side[] = [];

  const draw = (side: Side, rel: string, content = rel) => {
    const abs = path.join(side.storage, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  };
  const md5 = (side: Side, rel: string) => createHash("md5").update(fs.readFileSync(path.join(side.storage, rel))).digest("hex");
  const run = (side: Side, script: string, ...args: string[]) => execFileSync(process.execPath, ["--import", "tsx", `scripts/${script}.ts`, ...args], { cwd: BACKEND, env: { ...process.env, DATABASE_URL: side.url, STORAGE_DIR: side.storage }, encoding: "utf8", stdio: "pipe" });

  const open = async (name: string): Promise<Side> => {
    const db = await createThrowawayDb();
    const url = process.env.DATABASE_URL!;
    const { PrismaClient } = await import("@prisma/client");
    const side = { db, url, storage: path.join(TMP, name), prisma: new PrismaClient({ datasourceUrl: url }) };
    sides.push(side);
    return side;
  };

  const exam = async (side: Side, threadId: string, answers: string[]) => {
    const made = await side.prisma.exam.create({
      data: { threadId, title: `TST101 ${threadId}`, sourceUrl: "", subjectCode: "TST101", answerSource: "AI", totalQuestions: answers.length, questions: { create: answers.map((answer, i) => ({ number: i + 1, name: `Q${i + 1}`, imagePath: `exams/${threadId}/images/Q${i + 1}.webp`, sourceImage: "", answer })) } },
      include: { questions: { orderBy: { number: "asc" } } },
    });
    for (const q of made.questions) draw(side, q.imagePath);
    return made;
  };
  type Row = { id: number; imagePath: string };
  const member = (side: Side, q: Row, order: number[]) => ({ questionId: q.id, imagePath: q.imagePath, imageMd5: md5(side, q.imagePath), order, reason: "text" });
  const apply = (side: Side, options: Record<string, string[]>, groups: Record<string, ReturnType<typeof member>[]>) => {
    const file = path.join(TMP, "groups.json");
    fs.writeFileSync(file, JSON.stringify({ version: 1, groups: Object.entries(groups).map(([key, members]) => ({ key, subject: "TST101", canonical: members[0]!.questionId, stem: key, options: options[key] ?? ["yes", "no"], choose: 1, members })) }));
    run(side, "question-bank", "apply", `--groups=${file}`);
  };

  const rowsOf = async (side: Side, threadId: string) => {
    const rows = await side.prisma.examQuestion.findMany({ where: { exam: { threadId } }, orderBy: { number: "asc" }, include: { bankQuestion: true } });
    const logs = new Map((await side.prisma.bankMergeLog.findMany()).map((l) => [l.examQuestionId, l]));
    return rows.map((q) => {
      const log = logs.get(q.id);
      return { key: q.bankQuestion?.matchKey ?? null, answer: q.answer, picture: q.imagePath, map: log ? (JSON.parse(log.letterMap) as Record<string, string>) : null, applied: !!log?.appliedAt, logBank: log?.bankQuestionId === q.bankQuestionId };
    });
  };

  before(async () => {
    source = await open("source");
    target = await open("target");

    // Nguồn: A và B đã chuyển sang kho (B trộn phương án); C mới nối, chưa chuyển
    const a = await exam(source, "A", ["A", "A"]);
    const b = await exam(source, "B", ["B", "A"]);
    apply(source, {}, { k1: [member(source, a.questions[0]!, [0, 1]), member(source, b.questions[0]!, [1, 0])], k2: [member(source, a.questions[1]!, [0, 1])], k3: [member(source, b.questions[1]!, [0, 1])] });
    run(source, "question-bank", "cutover", `--report=${path.join(TMP, "cutover.jsonl")}`);
    const c = await exam(source, "C", ["B"]);
    const first = await source.prisma.examQuestion.findFirstOrThrow({ where: { examId: a.id, number: 1 } });
    apply(source, {}, { k1: [member(source, first, [0, 1]), member(source, c.questions[0]!, [1, 0])] });

    // Đích: một câu kho khác chiếm sẵn id 1, và câu k2 đã có với phương án theo thứ tự ngược
    const u = await exam(target, "U", ["A", "B"]);
    apply(target, { k2: ["no", "yes"] }, { other: [member(target, u.questions[0]!, [0, 1])], k2: [member(target, u.questions[1]!, [0, 1])] });

    run(source, "sync-exams", "export", BUNDLE);
    run(target, "sync-exams", "import", BUNDLE);
  });
  after(async () => {
    for (const side of sides.reverse()) {
      await side.prisma.$disconnect();
      await side.db.drop();
    }
    fs.rmSync(TMP, { recursive: true, force: true });
  });

  it("links imported rows to the bank question with the same key, not the same id", async () => {
    const [sourceA, targetA] = [await rowsOf(source, "A"), await rowsOf(target, "A")];
    assert.deepEqual(targetA[0], sourceA[0]); // câu kho mới ở đích: giữ nguyên ảnh, đáp án, nhật ký
    assert.ok(targetA[0]!.applied && fs.existsSync(path.join(target.storage, targetA[0]!.picture)));
    assert.deepEqual((await rowsOf(target, "B"))[0], (await rowsOf(source, "B"))[0]);
    assert.deepEqual((await rowsOf(target, "C"))[0], (await rowsOf(source, "C"))[0]); // câu chưa chuyển vẫn chưa chuyển
    const banks = await target.prisma.bankQuestion.findMany({ orderBy: { id: "asc" } });
    assert.deepEqual(banks.map((x) => x.matchKey).sort(), ["k1", "k2", "k3", "other"]);
  });

  it("keeps the target bank question and rewrites the row's letter map when the target orders the options differently", async () => {
    const row = (await rowsOf(target, "A"))[1]!;
    assert.deepEqual([row.key, row.answer, row.map, row.applied, row.logBank], ["k2", "A", { A: "B", B: "A" }, false, true]);
    const bank = await target.prisma.bankQuestion.findFirstOrThrow({ where: { matchKey: "k2" } });
    assert.deepEqual([bank.answer, bank.options, bank.imagePath], ["B", ["no", "yes"], "exams/U/images/Q2.webp"]);
  });

  it("adds nothing on a second import and passes the bank check, before and after a cutover", async () => {
    const count = async () => [await target.prisma.exam.count(), await target.prisma.bankQuestion.count(), await target.prisma.bankMergeLog.count()];
    const before_ = await count();
    run(target, "sync-exams", "import", BUNDLE);
    assert.deepEqual(await count(), before_);
    run(target, "question-bank", "verify"); // thoát khác 0 khi có lỗi hoặc câu chưa nối
    run(target, "question-bank", "cutover", `--report=${path.join(TMP, "target.jsonl")}`);
    run(target, "question-bank", "verify");
  });
});
