import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Kho câu hỏi với MySQL thật trên database dùng một lần (TEST_DB=1). Module đụng DB được import động sau khi đổi DATABASE_URL.
// Ảnh thật trong thư mục tạm: apply so nội dung ảnh, không chỉ đường dẫn
const STORAGE = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-bank-"));
process.env.STORAGE_DIR = STORAGE;
const draw = (rel: string, content = rel) => {
  const abs = path.join(STORAGE, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
};
const md5 = (rel: string) => createHash("md5").update(fs.readFileSync(path.join(STORAGE, rel))).digest("hex");

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  bank: (await import("../src/services/question-bank.service")).questionBankService,
  admin: (await import("../src/services/admin.exam.service")).adminExamService,
  exams: (await import("../src/repositories/exam.repository")).examRepository,
});
type Mods = Awaited<ReturnType<typeof load>>;

describe("question bank (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Mods;
  let threads = 0;

  type Q = { answer?: string; isReference?: boolean; topic?: string | null; imagePath?: string };
  /** Một đề mới: câu thứ i có số i + 1 và ảnh riêng của đề. */
  const exam = async (subjectCode: string | null, answerSource: string, questions: Q[]) => {
    const threadId = `t${++threads}`;
    const made = await m.prisma.exam.create({
      data: {
        threadId,
        title: `${subjectCode ?? "none"} ${threadId}`,
        sourceUrl: "",
        subjectCode,
        answerSource,
        totalQuestions: 20, // đủ cỡ đề được vào kho
        questions: {
          create: questions.map((q, i) => ({ number: i + 1, name: `Q${i + 1}`, imagePath: q.imagePath ?? `exams/${threadId}/images/Q${i + 1}.webp`, sourceImage: "", answer: q.answer ?? "A", isReference: q.isReference ?? false, topic: q.topic ?? null })),
        },
      },
      include: { questions: { orderBy: { number: "asc" } } },
    });
    for (const q of made.questions) draw(q.imagePath);
    return made;
  };

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
  });
  beforeEach(async () => {
    await m.prisma.exam.deleteMany();
    await m.prisma.bankQuestion.deleteMany();
  });
  after(async () => {
    await m?.prisma.$disconnect();
    await db?.drop();
    fs.rmSync(STORAGE, { recursive: true, force: true });
  });

  it("exports only real questions of exams that have a subject, with the subject upper-cased", async () => {
    const e = await exam("tst101", "AI", [{}, { isReference: true }]);
    await exam(null, "AI", [{}]);
    await exam("", "AI", [{}]);
    const q = e.questions[0]!;
    assert.deepEqual(await m.bank.exportRows(), [{ questionId: q.id, threadId: e.threadId, subject: "TST101", number: 1, imagePath: q.imagePath, examCreatedAt: e.createdAt.toISOString() }]);
  });

  it("takes only FE exams of 20 questions or more, never English subjects", async () => {
    const kept = await exam("JPD123", "AI", [{}]);
    const left = [await exam("ENT503", "AI", [{}]), await exam("enw492c", "AI", [{}])];
    const small = await exam("TST101", "AI", [{}]);
    const practical = await exam("TST101", "AI", [{}]);
    await m.prisma.exam.update({ where: { id: small.id }, data: { totalQuestions: 19 } });
    await m.prisma.exam.update({ where: { id: practical.id }, data: { kind: "PE" } });
    assert.deepEqual((await m.bank.exportRows()).map((r) => r.threadId), [kept.threadId]);
    const q = left[0]!.questions[0]!;
    const report = await m.bank.apply({ version: 1, groups: [{ key: "k1", subject: "ENT503", canonical: q.id, stem: "s", options: [], choose: 0, members: [{ questionId: q.id, imagePath: q.imagePath, imageMd5: md5(q.imagePath), order: [], reason: "single" }] }] } as never, {} as never, { dryRun: false });
    assert.deepEqual([report.created, report.skipped.map((s) => s.why)], [0, ["missing-question"]]);
  });

  // ----- apply + verify
  type Row = { id: number; imagePath: string };
  const member = (q: Row, order: number[] = [0, 1], reason = "text") => ({ questionId: q.id, imagePath: q.imagePath, imageMd5: fs.existsSync(path.join(STORAGE, q.imagePath)) ? md5(q.imagePath) : "0".repeat(32), order, reason });
  const group = (key: string, members: ReturnType<typeof member>[], extra: Record<string, unknown> = {}) => ({ key, subject: "TST101", canonical: members[0]!.questionId, stem: `stem ${key}`, options: ["yes", "no"], choose: 1, members, ...extra });
  const file = (...groups: ReturnType<typeof group>[]) => ({ version: 1 as const, groups }) as never;
  const apply = (f: never, ai: Record<string, unknown> = {}, dryRun = false) => m.bank.apply(f, ai as never, { dryRun });
  const banks = () => m.prisma.bankQuestion.findMany({ orderBy: { id: "asc" }, include: { questions: { orderBy: { id: "asc" }, select: { id: true } }, mergeLog: { orderBy: { examQuestionId: "asc" } } } });
  const pick = (b: { answer: string; answerSource: string; status: string }) => [b.answer, b.answerSource, b.status];
  const first = async (subject: string, source: string, q: Q = {}) => (await exam(subject, source, [q])).questions[0]!;

  it("joins two copies with reversed options into one bank question and logs the letter change", async () => {
    const a = await first("TST101", "AI", { answer: "A", topic: null });
    const b = await first("tst101", "AI", { answer: "B", topic: "Ch1" });
    const report = await apply(file(group("k1", [member(a), member(b, [1, 0])])));
    assert.deepEqual([report.created, report.linked, report.skipped, report.needsReview], [1, 2, [], []]);
    const [bank, ...rest] = await banks();
    assert.equal(rest.length, 0);
    assert.deepEqual(pick(bank!), ["A", "AI", "OK"]);
    assert.deepEqual([bank!.subjectCode, bank!.matchKey, bank!.imagePath, bank!.topic, bank!.chooseCount], ["TST101", "k1", a.imagePath, "Ch1", 1]);
    assert.deepEqual(bank!.options, ["yes", "no"]);
    assert.deepEqual(bank!.questions.map((q) => q.id), [a.id, b.id]);
    assert.deepEqual(bank!.mergeLog.map((l) => [l.examQuestionId, l.oldAnswer, l.oldImagePath, JSON.parse(l.letterMap), l.reason]), [[a.id, "A", a.imagePath, { A: "A", B: "B" }, "text"], [b.id, "B", b.imagePath, { A: "B", B: "A" }, "text"]]);
    const after_ = await m.prisma.examQuestion.findMany({ where: { id: { in: [a.id, b.id] } }, orderBy: { id: "asc" } });
    assert.deepEqual(after_.map((q) => [q.answer, q.imagePath, q.topic]), [["A", a.imagePath, null], ["B", b.imagePath, "Ch1"]]); // exam rows untouched
  });

  it("lists a conflict for review, takes the AI answer later and keeps it on the next run", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    const b = await first("TST101", "AI", { answer: "B" });
    const f = file(group("k1", [member(a), member(b)]));
    const r1 = await apply(f);
    assert.deepEqual(r1.needsReview, [{ key: "k1", subject: "TST101", imagePath: a.imagePath, options: ["yes", "no"], choose: 1, candidates: [{ answer: "A", source: "AI", exams: 1 }, { answer: "B", source: "AI", exams: 1 }] }]);
    assert.deepEqual(pick((await banks())[0]!), ["", "DEFAULT", "NEEDS_REVIEW"]);
    const r2 = await apply(f, { k1: { answer: "B", reason: "slide", source: "course", options: ["yes", "no"] } });
    assert.deepEqual(r2.needsReview, []);
    assert.deepEqual(pick((await banks())[0]!), ["B", "AI", "NEEDS_REVIEW"]);
    const r3 = await apply(f);
    assert.deepEqual([r3.needsReview, r3.unchanged], [[], 1]);
    assert.deepEqual(pick((await banks())[0]!), ["B", "AI", "NEEDS_REVIEW"]);
  });

  it("returns to OK when the copies stop disagreeing", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    const b = await first("TST101", "AI", { answer: "B" });
    const f = file(group("k1", [member(a), member(b)]));
    await apply(f, { k1: { answer: "B", reason: "r", source: "s", options: ["yes", "no"] } });
    await m.prisma.examQuestion.update({ where: { id: b.id }, data: { answer: "A" } });
    await apply(f);
    assert.deepEqual(pick((await banks())[0]!), ["A", "AI", "OK"]);
  });

  it("ignores a stored answer that names an option the picture does not have", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    const b = await first("TST101", "MANUAL", { answer: "E" });
    const r = await apply(file(group("k1", [member(a), member(b)])));
    assert.deepEqual([r.linked, r.needsReview], [2, []]);
    assert.deepEqual(pick((await banks())[0]!), ["A", "AI", "OK"]);
  });

  it("writes nothing in a dry run", async () => {
    const a = await first("TST101", "AI");
    const r = await apply(file(group("k1", [member(a)])), {}, true);
    assert.deepEqual([r.created, r.linked], [1, 1]);
    assert.deepEqual([await m.prisma.bankQuestion.count(), await m.prisma.bankMergeLog.count(), await m.prisma.examQuestion.count({ where: { bankQuestionId: { not: null } } })], [0, 0, 0]);
  });

  it("resumes after a partial run and then changes nothing", async () => {
    const a = await first("TST101", "AI");
    const b = await first("TST101", "AI");
    const g1 = group("k1", [member(a)]);
    const g2 = group("k2", [member(b)]);
    await apply(file(g1));
    const r2 = await apply(file(g1, g2));
    assert.deepEqual([r2.created, r2.linked, r2.unchanged], [1, 1, 1]);
    const r3 = await apply(file(g1, g2));
    assert.deepEqual([r3.created, r3.linked, r3.unchanged, r3.skipped], [0, 0, 2, []]);
    assert.equal(await m.prisma.bankMergeLog.count(), 2);
  });

  it("keeps the picture and letter order of an existing bank question when another copy becomes canonical", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    await apply(file(group("k1", [member(a)])));
    // lượt sau: bản mới (đảo thứ tự) được chọn làm chuẩn, nên chữ cái của nhóm khác chữ cái trong kho
    const b = await first("TST101", "AI", { answer: "B" });
    await apply(file(group("k1", [member(b), member(a, [1, 0])], { options: ["no", "yes"] })));
    const [bank] = await banks();
    assert.deepEqual([bank!.imagePath, bank!.options, bank!.answer, bank!.status], [a.imagePath, ["yes", "no"], "A", "OK"]);
    assert.deepEqual(JSON.parse(bank!.mergeLog.find((l) => l.examQuestionId === b.id)!.letterMap), { A: "B", B: "A" });
  });

  it("skips a group whose picture changed or whose question is gone, and writes the others", async () => {
    const a = await first("TST101", "AI");
    const b = await first("TST101", "AI");
    const c = await first("TST101", "AI");
    const other = await first("OTH101", "AI");
    const r = await apply(
      file(
        group("changed", [{ ...member(a), imagePath: "exams/old.webp" }]),
        group("gone", [member({ id: 999999, imagePath: "x" })]),
        group("subject", [member(other)]),
        group("order", [member(c, [0, 0])]),
        group("ok", [member(b)]),
      ),
    );
    assert.deepEqual(r.skipped, [{ key: "changed", why: "image-changed" }, { key: "gone", why: "missing-question" }, { key: "subject", why: "wrong-subject" }, { key: "order", why: "bad-order" }]);
    assert.deepEqual([r.created, r.linked], [1, 1]);
  });

  it("refuses to merge or split bank questions that are already linked", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    const b = await first("TST101", "AI", { answer: "A" });
    await apply(file(group("k1", [member(a)]), group("k2", [member(b)])));
    const merged = await apply(file(group("k1", [member(a), member(b)])));
    assert.deepEqual(merged.skipped, [{ key: "k1", why: "regroup" }]);

    await m.prisma.exam.deleteMany();
    await m.prisma.bankQuestion.deleteMany();
    const c = await first("TST101", "AI", { answer: "A" });
    const d = await first("TST101", "AI", { answer: "A" });
    await apply(file(group("k3", [member(c), member(d)])));
    const split = await apply(file(group("k3", [member(c)]), group("k4", [member(d)])));
    assert.deepEqual(split.skipped, [{ key: "k3", why: "regroup" }, { key: "k4", why: "regroup" }]);
  });

  it("tells the admin in how many exams each question appears, counting an exam once", async () => {
    const one = await exam("TST101", "AI", [{}, {}, {}]);
    const two = await first("TST101", "AI");
    const [a, b] = one.questions;
    await apply(file(group("k1", [member(a!), member(b!), member(two)])));
    await m.prisma.bankQuestion.updateMany({ data: { status: "NEEDS_REVIEW" } });
    const detail = await m.admin.detail(one.id);
    assert.deepEqual(detail.questions.map((q) => [q.number, q.examCount, q.needsReview]), [[1, 2, true], [2, 2, true], [3, null, false]]);
    assert.ok(detail.questions.every((q) => !("bankQuestion" in q)));
  });

  it("skips a copy found by key whose options are not the stored ones", async () => {
    const a = await first("TST101", "AI");
    await apply(file(group("k1", [member(a)])));
    const b = await first("TST101", "AI");
    assert.deepEqual((await apply(file(group("k1", [member(b)], { options: ["maybe", "yes"] })))).skipped, [{ key: "k1", why: "regroup" }]);
  });

  it("verify passes after a full run and names what is wrong otherwise", async () => {
    const a = await first("TST101", "AI");
    const b = await first("TST101", "AI");
    await apply(file(group("k1", [member(a)])));
    const partial = await m.bank.verify();
    assert.deepEqual([partial.eligible, partial.linked, partial.unlinked, partial.problems, partial.unused], [2, 1, [b.id], [], 0]);
    await apply(file(group("k1", [member(a)]), group("k2", [member(b)])));
    assert.deepEqual(await m.bank.verify(), { eligible: 2, linked: 2, unlinked: [], unused: 0, problems: [] });
    await m.prisma.bankMergeLog.deleteMany({ where: { examQuestionId: a.id } });
    await m.prisma.exam.updateMany({ where: { questions: { some: { id: b.id } } }, data: { subjectCode: "OTH101" } });
    await m.prisma.bankQuestion.create({ data: { subjectCode: "TST101", matchKey: "orphan", imagePath: "x", answerSource: "DEFAULT", stem: "", options: [], chooseCount: 1 } });
    const { problems, unused } = await m.bank.verify();
    assert.equal(unused, 1); // a bank question without exams is kept, not an error
    assert.equal(problems.length, 2);
    for (const word of [/subject/, /merge log/]) assert.ok(problems.some((p) => word.test(p)), String(word));
  });

  // ----- after linking: pictures change, answers come from elsewhere
  it("detaches a question whose picture was replaced and never takes its answer", async () => {
    const a = await first("TST101", "MANUAL", { answer: "A" });
    await apply(file(group("k1", [member(a)])));
    draw("exams/new/Q.webp", "another question");
    await m.prisma.examQuestion.update({ where: { id: a.id }, data: { imagePath: "exams/new/Q.webp", answer: "B" } });
    assert.match((await m.bank.verify()).problems.join(), /picture changed/);
    const r = await apply(file(group("k2", [member({ id: a.id, imagePath: "exams/new/Q.webp" })], { options: ["left", "right"] })));
    assert.deepEqual([r.detached, r.created, r.linked, r.skipped], [[a.id], 1, 1, []]);
    const [old, fresh] = await banks();
    assert.deepEqual([old!.answer, old!.questions.length, fresh!.matchKey, fresh!.answer], ["A", 0, "k2", "B"]);
    assert.deepEqual((await m.bank.verify()).problems, []);
  });

  it("does not let a copy overwritten in place rewrite the other copies' answer", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    const b = await first("TST101", "AI", { answer: "A" });
    await apply(file(group("k1", [member(a), member(b)])));
    draw(a.imagePath, "same question, options swapped on the picture");
    await m.prisma.examQuestion.update({ where: { id: a.id }, data: { answer: "B" } });
    const r = await apply(file(group("k1", [member(a, [1, 0]), member(b)], { canonical: b.id })));
    assert.deepEqual([r.detached, r.linked, r.skipped], [[a.id], 1, []]);
    assert.deepEqual(pick((await banks())[0]!), ["A", "AI", "OK"]);
  });

  it("skips a picture that changed between export and apply, even under the same name", async () => {
    const a = await first("TST101", "AI");
    const g = group("k1", [member(a)]);
    draw(a.imagePath, "redrawn");
    assert.deepEqual((await apply(file(g))).skipped, [{ key: "k1", why: "image-changed" }]);
  });

  it("unlinks a question when the admin uploads a new picture for it", async () => {
    const e = await exam("TST101", "AI", [{}]);
    const q = e.questions[0]!;
    await apply(file(group("k1", [member(q)])));
    await m.exams.saveUploadedQuestions(m.prisma, e.id, [{ number: 1, name: "Q1", imagePath: "exams/x/Q1-new.webp" }], [1], []);
    assert.equal((await m.prisma.examQuestion.findUniqueOrThrow({ where: { id: q.id } })).bankQuestionId, null);
  });

  it("reads an AI answer through the option texts it was given for", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    const b = await first("TST101", "AI", { answer: "B" });
    const f = file(group("k1", [member(a), member(b)]));
    await apply(f, { k1: { answer: "A", reason: "r", source: "s", options: ["no", "yes"] } }); // "A" meant "no"
    assert.deepEqual(pick((await banks())[0]!), ["B", "AI", "NEEDS_REVIEW"]);
    const r = await apply(f, { k1: { answer: "A", reason: "r", source: "s", options: ["maybe", "yes"] } });
    assert.deepEqual([pick((await banks())[0]!), r.needsReview], [["B", "AI", "NEEDS_REVIEW"], []]); // unusable answer: the stored one stays
  });

  it("moves a kept AI answer with its option when an unused bank question is adopted again", async () => {
    const a = await first("TST101", "AI", { answer: "A" });
    const b = await first("TST101", "AI", { answer: "B" });
    await apply(file(group("k1", [member(a), member(b)])), { k1: { answer: "A", reason: "r", source: "s", options: ["yes", "no"] } });
    await m.prisma.exam.deleteMany();
    const c = await first("TST101", "AI", { answer: "A" });
    const d = await first("TST101", "AI", { answer: "B" });
    await apply(file(group("k1", [member(c), member(d)], { options: ["no", "yes"] })));
    assert.deepEqual(pick((await banks())[0]!), ["B", "AI", "NEEDS_REVIEW"]);
  });

  it("flags an outvoted manual answer and an answer no picture letter can hold", async () => {
    const [a, b, c] = [await first("TST101", "MANUAL", { answer: "B" }), await first("TST101", "AI", { answer: "A" }), await first("TST101", "AI", { answer: "A" })];
    const d = await first("TST101", "MANUAL", { answer: "E" });
    await apply(file(group("k1", [member(a), member(b), member(c)]), group("k2", [member(d)])));
    assert.deepEqual((await banks()).map(pick), [["B", "MANUAL", "NEEDS_REVIEW"], ["", "DEFAULT", "NEEDS_REVIEW"]]);
  });
});
