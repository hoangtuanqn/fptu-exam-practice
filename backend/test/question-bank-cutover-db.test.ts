import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Chuyển đề sang kho (cutover) với MySQL thật trên database dùng một lần (TEST_DB=1) và ảnh trong thư mục tạm.
const STORAGE = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-cutover-"));
process.env.STORAGE_DIR = STORAGE;
const at = (rel: string) => path.join(STORAGE, rel);
const draw = (rel: string, content = rel) => {
  fs.mkdirSync(path.dirname(at(rel)), { recursive: true });
  fs.writeFileSync(at(rel), content);
};
const md5 = (rel: string) => createHash("md5").update(fs.readFileSync(at(rel))).digest("hex");
const BANK_PICTURE = /^bank\/TST101\/\d+-[0-9a-f]{8}\.webp$/;

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  bank: (await import("../src/services/question-bank.service")).questionBankService,
  cut: (await import("../src/services/question-bank-cutover.service")).questionBankCutoverService,
});
type Mods = Awaited<ReturnType<typeof load>>;
type Records = Parameters<Mods["cut"]["cutoverVerify"]>[0];

describe("question bank cutover (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Mods;
  let n = 0;
  let records: Records = [];

  const exam = async (answers: string[]) => {
    const threadId = `c${++n}`;
    const made = await m.prisma.exam.create({
      data: { threadId, title: `TST101 ${threadId}`, sourceUrl: "", subjectCode: "TST101", answerSource: "AI", totalQuestions: 20, questions: { create: answers.map((answer, i) => ({ number: i + 1, name: `Q${i + 1}`, imagePath: `exams/${threadId}/images/Q${i + 1}.webp`, sourceImage: "", answer })) } },
      include: { questions: { orderBy: { number: "asc" } } },
    });
    for (const q of made.questions) draw(q.imagePath);
    return made;
  };
  const user = async () => (await m.prisma.user.create({ data: { email: `c${++n}@example.invalid`, fullName: "x", password: "x" } })).id;

  type Row = { id: number; imagePath: string };
  const member = (q: Row, order: number[]) => ({ questionId: q.id, imagePath: q.imagePath, imageMd5: md5(q.imagePath), order, reason: "text" });
  const group = (key: string, members: ReturnType<typeof member>[]) => ({ key, subject: "TST101", canonical: members[0]!.questionId, stem: `stem ${key}`, options: ["yes", "no"], choose: 1, members });
  const apply = (...groups: ReturnType<typeof group>[]) => m.bank.apply({ version: 1, groups } as never, {} as never, { dryRun: false });
  const cutover = (dryRun = false) => m.cut.cutover({ dryRun, record: async (entries) => void records.push(...entries) });

  /** Hai đề chung hai câu, đề hai trộn phương án. Câu 1 hai đề ghi cùng đáp án; câu 2 mâu thuẫn nên chờ duyệt. */
  async function twoExams() {
    const one = await exam(["A", "A"]);
    const two = await exam(["B", "A"]);
    await apply(group("k1", [member(one.questions[0]!, [0, 1]), member(two.questions[0]!, [1, 0])]), group("k2", [member(one.questions[1]!, [0, 1]), member(two.questions[1]!, [1, 0])]));
    await m.prisma.bankQuestion.updateMany({ where: { matchKey: "k1" }, data: { topic: "Ch1" } });
    return { one, two };
  }

  /** Lịch sử của một đề, viết theo chữ cái trên ảnh của đề đó. */
  async function history(examId: string) {
    const [u, other] = [await user(), await user()];
    const attempt = await m.prisma.examAttempt.create({ data: { userId: u, examId, mode: "PRACTICE", score: 5, totalGraded: 2, correct: 1, wrong: 1, skipped: 0, durationSec: 1, details: [{ number: 1, chosen: ["B"], correct: ["B"], outcome: "correct" }, { number: 2, chosen: ["B"], correct: ["A"], outcome: "wrong" }] } });
    const session = await m.prisma.practiceSession.create({ data: { userId: u, examId, mode: "PRACTICE", answers: { "1": ["B"], "2": ["A"] }, checked: [], flagged: [], updatedAt: new Date("2026-01-02T03:04:05Z") } });
    await m.prisma.examQuestionVote.create({ data: { examId, questionNumber: 1, userId: u, answers: "B" } });
    await m.prisma.examQuestionVote.create({ data: { examId, questionNumber: 2, userId: u, answers: "A B" } });
    await m.prisma.examComment.create({ data: { examId, questionNumber: 1, userId: u, body: "B", status: "APPROVED", autoVote: true } });
    await m.prisma.examComment.create({ data: { examId, questionNumber: 1, userId: other, body: "B", status: "APPROVED" } });
    await m.prisma.answerReport.create({ data: { userId: u, examId, questionNumber: 1, currentAnswer: "B", proposedAnswer: "A", reason: "r" } });
    await m.prisma.answerReport.create({ data: { userId: other, examId, questionNumber: 1, currentAnswer: "B", proposedAnswer: "A", reason: "r", status: "REJECTED" } });
    return { attempt: attempt.id, session: session.id };
  }

  async function snapshot(examId: string) {
    const [rows, attempt, session, votes, comments, reports] = await Promise.all([
      m.prisma.examQuestion.findMany({ where: { examId }, orderBy: { number: "asc" } }),
      m.prisma.examAttempt.findFirst({ where: { examId } }),
      m.prisma.practiceSession.findFirst({ where: { examId } }),
      m.prisma.examQuestionVote.findMany({ where: { examId }, orderBy: { questionNumber: "asc" } }),
      m.prisma.examComment.findMany({ where: { examId }, orderBy: { autoVote: "desc" } }),
      m.prisma.answerReport.findMany({ where: { examId }, orderBy: { status: "asc" } }),
    ]);
    return {
      answers: rows.map((q) => q.answer),
      pictures: rows.map((q) => q.imagePath),
      topics: rows.map((q) => q.topic),
      attempt: attempt && (attempt.details as { number: number; chosen: string[]; correct: string[]; outcome: string }[]).map((d) => `${d.chosen}/${d.correct}/${d.outcome}`),
      session: session && [session.answers, session.updatedAt.toISOString()],
      votes: votes.map((v) => v.answers),
      comments: comments.map((c) => c.body),
      reports: reports.map((r) => `${r.status} ${r.currentAnswer}>${r.proposedAnswer}`),
    };
  }
  const explain = (examId: string, questionNumber: number) => m.prisma.questionExplanation.create({ data: { examId, questionNumber, content: "c", model: "m" } });
  const explained = async () => (await m.prisma.questionExplanation.findMany()).map((e) => `${e.examId}:${e.questionNumber}`).sort();
  const unapplied = () => m.prisma.bankMergeLog.count({ where: { appliedAt: null } });

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
  });
  beforeEach(async () => {
    records = [];
    await m.prisma.exam.deleteMany();
    await m.prisma.bankQuestion.deleteMany();
    fs.rmSync(at("bank"), { recursive: true, force: true });
  });
  after(async () => {
    await m?.prisma.$disconnect();
    await db?.drop();
    fs.rmSync(STORAGE, { recursive: true, force: true });
  });

  it("points both exams at the bank picture and answer and rewrites the history of the reordered one", async () => {
    const { one, two } = await twoExams();
    await history(two.id);
    for (const [examId, number] of [[one.id, 1], [one.id, 2], [two.id, 1], [two.id, 2]] as const) await explain(examId, number);
    const report = await cutover();
    assert.deepEqual([report.pictures, report.exams, report.rows, report.skipped], [2, 2, 4, []]);

    const [a, b] = [await snapshot(one.id), await snapshot(two.id)];
    assert.match(a.pictures[0]!, BANK_PICTURE);
    assert.deepEqual(b.pictures, a.pictures);
    assert.equal(fs.readFileSync(at(a.pictures[0]!), "utf8"), one.questions[0]!.imagePath); // ảnh của bản chuẩn
    assert.ok(fs.existsSync(at(two.questions[0]!.imagePath))); // ảnh cũ chưa xoá
    assert.deepEqual([a.answers, b.answers], [["A", "A"], ["A", "B"]]); // câu 2 chờ duyệt: đề hai giữ đáp án của nó, viết theo ảnh kho
    assert.deepEqual([a.topics, b.topics], [["Ch1", null], ["Ch1", null]]);
    assert.deepEqual(b.attempt, ["A/A/correct", "A/B/wrong"]);
    assert.deepEqual(b.session, [{ "1": ["A"], "2": ["B"] }, "2026-01-02T03:04:05.000Z"]);
    assert.deepEqual(b.votes, ["A", "A B"]);
    assert.deepEqual(b.comments, ["A", "B"]); // bình luận người dùng tự viết giữ nguyên
    assert.deepEqual(b.reports, ["PENDING A>B", "REJECTED B>A"]);
    assert.deepEqual(await explained(), [`${one.id}:1`, `${one.id}:2`].sort());
    assert.equal(await unapplied(), 0);

    assert.deepEqual(await m.cut.cutoverVerify(records), []);
    assert.deepEqual((await m.bank.verify()).problems, []);
    const again = await cutover();
    assert.deepEqual([again.pictures, again.rows], [0, 0]);
    assert.deepEqual(await snapshot(two.id), b);
  });

  it("reports an attempt whose letters no longer say what was chosen", async () => {
    const { two } = await twoExams();
    const h = await history(two.id);
    await cutover();
    await m.prisma.examAttempt.update({ where: { id: h.attempt }, data: { details: [{ number: 1, chosen: ["B"], correct: ["A"], outcome: "correct" }, { number: 2, chosen: ["A"], correct: ["B"], outcome: "wrong" }] } });
    const problems = await m.cut.cutoverVerify(records);
    assert.equal(problems.length, 2); // số câu đúng đổi và chữ đã chọn của câu 1 mang nghĩa khác
    assert.ok(problems.every((p) => p.includes(h.attempt)));
  });

  it("finishes the remaining exam after an interrupted run, without rewriting twice", async () => {
    const { one, two } = await twoExams();
    await history(two.id);
    let calls = 0;
    await assert.rejects(m.cut.cutover({ dryRun: false, record: async () => void (assert.equal(++calls < 2, true)) }));
    assert.equal(await unapplied(), 2);
    assert.deepEqual((await snapshot(two.id)).attempt, ["B/B/correct", "B/A/wrong"]);
    assert.match((await snapshot(one.id)).pictures[0]!, BANK_PICTURE);

    const rest = await cutover();
    assert.deepEqual([rest.exams, rest.rows], [1, 2]);
    assert.deepEqual((await snapshot(two.id)).attempt, ["A/A/correct", "A/B/wrong"]);
    assert.deepEqual(await m.cut.cutoverVerify(records), []);
  });

  const outside = (examId: string) => m.prisma.exam.update({ where: { id: examId }, data: { totalQuestions: 10 } });
  const links = (examId: string) => m.prisma.examQuestion.count({ where: { examId, bankQuestionId: { not: null } } });

  it("gives an exam outside the rule its own pictures, answers and history letters back", async () => {
    const { one, two } = await twoExams();
    await history(two.id);
    const original = await snapshot(two.id);
    await cutover();
    await explain(two.id, 1);
    await explain(one.id, 1);
    await outside(two.id);
    assert.equal((await m.bank.verify()).problems.length, 2);

    const dry = await m.cut.release({ dryRun: true });
    assert.deepEqual([dry.exams, dry.rows, await links(two.id)], [1, 2, 2]);

    const report = await m.cut.release({ dryRun: false });
    assert.deepEqual([report.exams, report.rows, report.explanationsDeleted, report.removedBankQuestions, report.skipped], [1, 2, 1, 0, []]);
    const restored = await snapshot(two.id);
    assert.deepEqual({ ...restored, topics: [] }, { ...original, topics: [] });
    assert.deepEqual([await links(two.id), await links(one.id)], [0, 2]);
    assert.equal(await m.prisma.bankMergeLog.count(), 2);
    assert.deepEqual(await explained(), [`${one.id}:1`]);
    assert.deepEqual((await m.bank.verify()).problems, []);
    assert.equal((await m.cut.release({ dryRun: false })).rows, 0);
  });

  it("removes bank questions no exam uses after a release, and only unlinks rows not cut over yet", async () => {
    const { one, two } = await twoExams();
    await outside(one.id);
    await outside(two.id);
    const report = await m.cut.release({ dryRun: false });
    assert.deepEqual([report.rows, report.removedBankQuestions, await m.prisma.bankQuestion.count()], [4, 2, 0]);
    assert.deepEqual((await snapshot(two.id)).answers, ["B", "A"]);
  });

  it("keeps a row linked when its old picture is gone", async () => {
    const { two } = await twoExams();
    await cutover();
    await outside(two.id);
    fs.rmSync(at(two.questions[0]!.imagePath));
    const report = await m.cut.release({ dryRun: false });
    assert.deepEqual([report.rows, report.skipped, await links(two.id)], [1, [{ examQuestionId: two.questions[0]!.id, why: "picture" }], 1]);
  });

  it("exports only new questions plus one bank copy per question of their subjects, carrying the stored text", async () => {
    const { one, two } = await twoExams();
    await cutover();
    assert.deepEqual(await m.bank.exportRows({ onlyNew: true }), []);

    const later = await exam(["B"]);
    const other = await exam(["A"]);
    await m.prisma.exam.update({ where: { id: other.id }, data: { subjectCode: "TST202" } });
    await m.prisma.examQuestion.updateMany({ where: { examId: other.id }, data: { isReference: true } }); // môn không có câu mới cần dò
    const rows = await m.bank.exportRows({ onlyNew: true });
    const fresh = rows.filter((r) => !r.text);
    assert.deepEqual(fresh.map((r) => r.questionId), [later.questions[0]!.id]);
    const copies = rows.filter((r) => r.text);
    assert.deepEqual(copies.map((r) => [r.subject, r.text, r.oldImagePath, BANK_PICTURE.test(r.imagePath)]), [
      ["TST101", { stem: "stem k1", options: ["yes", "no"], choose: 1 }, one.questions[0]!.imagePath, true],
      ["TST101", { stem: "stem k2", options: ["yes", "no"], choose: 1 }, one.questions[1]!.imagePath, true],
    ]);
    assert.ok(copies.every((r) => r.threadId === one.threadId));
    assert.notEqual(two.id, one.id);
  });

  it("writes nothing on a dry run", async () => {
    const { two } = await twoExams();
    await history(two.id);
    await explain(two.id, 1);
    const before_ = await snapshot(two.id);
    const report = await cutover(true);
    assert.deepEqual([report.dryRun, report.pictures, report.exams, report.rows, report.explanationsDeleted], [true, 2, 2, 4, 1]);
    assert.deepEqual(report.history, { attempts: 1, sessions: 1, votes: 1, comments: 1, reports: 1 }); // phiếu "A B" đổi chỗ vẫn là "A B"
    assert.deepEqual(await snapshot(two.id), before_);
    assert.deepEqual([fs.existsSync(at("bank")), await unapplied(), records.length, (await explained()).length], [false, 4, 0, 1]);
  });

  it("refuses to start while the bank check finds problems", async () => {
    const { two } = await twoExams();
    draw(two.questions[0]!.imagePath, "another picture");
    await assert.rejects(cutover(), /verify/);
    assert.equal(await unapplied(), 4);
  });

  it("takes the picture of another copy with the same order when the first one left, else leaves the question alone", async () => {
    const first = await exam(["A", "A"]);
    const second = await exam(["A", "B"]);
    const gone = await exam(["A", "A"]);
    await apply(
      group("k1", [member(first.questions[0]!, [0, 1]), member(second.questions[0]!, [0, 1]), member(gone.questions[0]!, [0, 1])]),
      group("k2", [member(first.questions[1]!, [0, 1]), member(second.questions[1]!, [1, 0])]),
    );
    await m.prisma.exam.delete({ where: { id: first.id } }); // bản chuẩn của cả hai câu không còn
    fs.rmSync(at(`exams/${first.threadId}`), { recursive: true, force: true });
    const report = await cutover();
    assert.deepEqual([report.rows, report.skipped.length, report.skipped[0]!.why], [2, 1, "picture"]);
    const bank = await m.prisma.bankQuestion.findFirstOrThrow({ where: { matchKey: "k1" } });
    assert.equal(fs.readFileSync(at(bank.imagePath), "utf8"), second.questions[0]!.imagePath);
    assert.equal((await snapshot(second.id)).pictures[1], second.questions[1]!.imagePath);
    assert.equal((await m.prisma.bankMergeLog.findUniqueOrThrow({ where: { examQuestionId: second.questions[1]!.id } })).appliedAt, null);
  });

  it("links later copies to a cut-over question by the letters now on the exam", async () => {
    const { two } = await twoExams();
    await cutover();
    const rows = (await m.prisma.examQuestion.findMany({ where: { examId: two.id }, orderBy: { number: "asc" } }));
    const later = await exam(["B"]);
    const r = await apply(group("k1", [member(rows[0]!, [0, 1]), member(later.questions[0]!, [1, 0])]));
    assert.deepEqual([r.detached, r.skipped, r.linked], [[], [], 1]);
    const log = await m.prisma.bankMergeLog.findUniqueOrThrow({ where: { examQuestionId: later.questions[0]!.id } });
    assert.deepEqual([JSON.parse(log.letterMap), log.appliedAt], [{ A: "B", B: "A" }, null]);
    const bank = await m.prisma.bankQuestion.findFirstOrThrow({ where: { matchKey: "k1" } });
    assert.deepEqual([bank.answer, bank.status], ["A", "OK"]);
    const next = await cutover();
    assert.deepEqual([next.pictures, next.rows], [0, 1]);
  });

  it("keeps the shared answer of a cut-over question when it is grouped again, asking for review if a copy disagrees", async () => {
    const { one } = await twoExams();
    await cutover();
    const row = await m.prisma.examQuestion.findFirstOrThrow({ where: { examId: one.id, number: 1 } });
    const later = await exam(["B"]);
    await m.prisma.exam.update({ where: { id: later.id }, data: { answerSource: "MANUAL" } });
    const bank = async () => {
      const b = await m.prisma.bankQuestion.findFirstOrThrow({ where: { matchKey: "k1" } });
      return [b.answer, b.answerSource, b.status, b.topic];
    };
    await apply(group("k1", [member(row, [0, 1]), member(later.questions[0]!, [0, 1])]));
    assert.deepEqual(await bank(), ["A", "AI", "NEEDS_REVIEW", "Ch1"]);
    assert.equal((await snapshot(one.id)).answers[0], "A");
    await apply(group("k1", [member(row, [0, 1])])); // chỉ còn bản đã chuyển: vẫn chờ người duyệt
    assert.deepEqual(await bank(), ["A", "AI", "NEEDS_REVIEW", "Ch1"]);
  });

  it("treats a row linked again after its picture changed as not yet cut over", async () => {
    const { two } = await twoExams();
    await cutover();
    const row = await m.prisma.examQuestion.findFirstOrThrow({ where: { examId: two.id, number: 1 } });
    draw(`exams/${two.threadId}/images/new.webp`);
    await m.prisma.examQuestion.update({ where: { id: row.id }, data: { imagePath: `exams/${two.threadId}/images/new.webp` } });
    assert.equal((await m.bank.verify()).problems.length, 1); // dòng đã chuyển đổi mà đổi ảnh thì liên kết cũ không còn đúng
    await m.prisma.examQuestion.update({ where: { id: row.id }, data: { bankQuestionId: null } });
    await apply(group("k9", [member({ id: row.id, imagePath: `exams/${two.threadId}/images/new.webp` }, [0, 1])]));
    assert.equal((await m.prisma.bankMergeLog.findUniqueOrThrow({ where: { examQuestionId: row.id } })).appliedAt, null);
  });
});
