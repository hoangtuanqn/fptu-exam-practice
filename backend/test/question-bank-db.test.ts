import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Kho câu hỏi với MySQL thật trên database dùng một lần (TEST_DB=1). Module đụng DB được import động sau khi đổi DATABASE_URL.
const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  bank: (await import("../src/services/question-bank.service")).questionBankService,
  admin: (await import("../src/services/admin.exam.service")).adminExamService,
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
    return m.prisma.exam.create({
      data: {
        threadId,
        title: `${subjectCode ?? "none"} ${threadId}`,
        sourceUrl: "",
        subjectCode,
        answerSource,
        totalQuestions: questions.length,
        questions: {
          create: questions.map((q, i) => ({ number: i + 1, name: `Q${i + 1}`, imagePath: q.imagePath ?? `exams/${threadId}/images/Q${i + 1}.webp`, sourceImage: "", answer: q.answer ?? "A", isReference: q.isReference ?? false, topic: q.topic ?? null })),
        },
      },
      include: { questions: { orderBy: { number: "asc" } } },
    });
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
  });

  it("exports only real questions of exams that have a subject, with the subject upper-cased", async () => {
    const e = await exam("tst101", "AI", [{}, { isReference: true }]);
    await exam(null, "AI", [{}]);
    await exam("", "AI", [{}]);
    const q = e.questions[0]!;
    assert.deepEqual(await m.bank.exportRows(), [{ questionId: q.id, threadId: e.threadId, subject: "TST101", number: 1, imagePath: q.imagePath, examCreatedAt: e.createdAt.toISOString() }]);
  });

  // ----- apply + verify
  type Row = { id: number; imagePath: string };
  const member = (q: Row, order: number[] = [0, 1], reason = "text") => ({ questionId: q.id, imagePath: q.imagePath, order, reason });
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
    const r2 = await apply(f, { k1: { answer: "B", reason: "slide", source: "course" } });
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
    await apply(f, { k1: { answer: "B", reason: "r", source: "s" } });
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

  it("verify passes after a full run and names what is wrong otherwise", async () => {
    const a = await first("TST101", "AI");
    const b = await first("TST101", "AI");
    await apply(file(group("k1", [member(a)])));
    const partial = await m.bank.verify();
    assert.deepEqual([partial.eligible, partial.linked, partial.unlinked, partial.problems], [2, 1, [b.id], []]);
    await apply(file(group("k1", [member(a)]), group("k2", [member(b)])));
    assert.deepEqual(await m.bank.verify(), { eligible: 2, linked: 2, unlinked: [], problems: [] });
    await m.prisma.bankMergeLog.deleteMany({ where: { examQuestionId: a.id } });
    await m.prisma.exam.updateMany({ where: { questions: { some: { id: b.id } } }, data: { subjectCode: "OTH101" } });
    await m.prisma.bankQuestion.create({ data: { subjectCode: "TST101", matchKey: "orphan", imagePath: "x", answerSource: "DEFAULT", stem: "", options: [], chooseCount: 1 } });
    const { problems } = await m.bank.verify();
    assert.equal(problems.length, 3);
    for (const word of [/subject/, /no exam question/, /merge log/]) assert.ok(problems.some((p) => word.test(p)), String(word));
  });
});
