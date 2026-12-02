import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Ghi đáp án, chủ đề qua kho câu hỏi: một lần sửa đúng ở mọi đề (TEST_DB=1).
const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  admin: (await import("../src/services/admin.exam.service")).adminExamService,
  reports: (await import("../src/services/answer-report.service")).answerReportService,
  write: (await import("../src/services/question-bank-write.service")).bankWrite,
  bank: (await import("../src/services/question-bank.service")).questionBankService,
  exams: (await import("../src/repositories/exam.repository")).examRepository,
  labeler: (await import("../src/services/ai/topic-labeler.service")).topicLabelerService,
});
type Mods = Awaited<ReturnType<typeof load>>;

describe("question bank writes (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Mods;
  let admin = "";
  let n = 0;
  const identity = { A: "A", B: "B", C: "C" };
  const swapped = { A: "B", B: "A", C: "C" }; // chữ trên ảnh của đề -> chữ trên ảnh kho

  const user = async (role = "USER") => (await m.prisma.user.create({ data: { email: `u${++n}@example.invalid`, fullName: `u${n}`, password: "x", role: role as "USER" } })).id;
  const exam = async (answers: string[], source = "AI", subjectCode = "TST101") =>
    m.prisma.exam.create({
      data: { threadId: `w${++n}`, title: `${subjectCode} w${n}`, sourceUrl: "", subjectCode, answerSource: source, totalQuestions: 20, questions: { create: answers.map((answer, i) => ({ number: i + 1, name: `Q${i + 1}`, imagePath: `exams/w${n}/images/Q${i + 1}.webp`, sourceImage: "", answer })) } },
      include: { questions: { orderBy: { number: "asc" } } },
    });
  type Q = { id: number; imagePath: string; answer: string };
  /** Một câu kho nối các câu của đề; map = bảng đổi chữ của từng câu; applied = đã chuyển đổi (dòng đề theo đúng kho). */
  const link = async (rows: [Q, Record<string, string>][], bank: { answer?: string; status?: string; answerSource?: string; topic?: string } = {}, applied = false) => {
    const b = await m.prisma.bankQuestion.create({ data: { subjectCode: "TST101", matchKey: `k${++n}`, imagePath: rows[0]![0].imagePath, answer: bank.answer ?? "A", answerSource: bank.answerSource ?? "AI", status: bank.status ?? "OK", topic: bank.topic ?? null, stem: "s", options: ["x", "y", "z"], chooseCount: 1 } });
    for (const [q, map] of rows) {
      await m.prisma.examQuestion.update({ where: { id: q.id }, data: { bankQuestionId: b.id } });
      await m.prisma.bankMergeLog.create({ data: { bankQuestionId: b.id, examQuestionId: q.id, oldImagePath: q.imagePath, oldAnswer: q.answer, letterMap: JSON.stringify(map), reason: "text", appliedAt: applied ? new Date() : null } });
    }
    return b.id;
  };
  const answerOf = async (id: number) => (await m.prisma.examQuestion.findUniqueOrThrow({ where: { id } })).answer;
  const bankOf = (id: number) => m.prisma.bankQuestion.findUniqueOrThrow({ where: { id } });
  const explain = (examId: string, questionNumber: number) => m.prisma.questionExplanation.create({ data: { examId, questionNumber, content: "c", model: "m" } });
  const explanations = () => m.prisma.questionExplanation.count();
  const change = (examId: string, number: number, answer?: string, isReference?: boolean) => m.admin.saveQuestions(admin, examId, { changes: [{ number, answer, isReference }] });

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    admin = await user("ADMIN");
  });
  beforeEach(async () => {
    await m.prisma.exam.deleteMany();
    await m.prisma.bankQuestion.deleteMany();
  });
  after(async () => {
    await m?.prisma.$disconnect();
    await db?.drop();
  });

  it("moves an exam without answers to AI once every question is linked to a bank question with a real answer", async () => {
    const fresh = async (source: string) =>
      m.prisma.exam.create({
        data: { threadId: `p${++n}`, title: `TST101 p${n}`, sourceUrl: "", subjectCode: "TST101", answerSource: source, totalQuestions: 2, questions: { create: [1, 2].map((i) => ({ number: i, name: `Q${i}`, imagePath: `exams/p${n}/Q${i}.webp`, sourceImage: "", answer: "A" })) } },
        include: { questions: { orderBy: { number: "asc" } } },
      });
    const sourceOf = async (id: string) => (await m.prisma.exam.findUniqueOrThrow({ where: { id } })).answerSource;
    const linked = await fresh("DEFAULT");
    const loose = await fresh("DEFAULT"); // đáp án A tạm, chưa nối kho: không được coi là đã có đáp án
    const [q1, q2] = linked.questions;
    const first = await link([[q1!, identity]], { answer: "" });
    await link([[q2!, identity]], { answer: "" });
    await m.prisma.$transaction((tx) => m.write.setBankAnswer(tx, first, "B"));
    assert.equal(await sourceOf(linked.id), "DEFAULT", "one question is still unanswered");
    const second = (await m.prisma.examQuestion.findUniqueOrThrow({ where: { id: q2!.id } })).bankQuestionId!;
    await m.prisma.$transaction((tx) => m.write.setBankAnswer(tx, second, "C"));
    assert.equal(await sourceOf(linked.id), "AI");
    assert.equal(await m.exams.promoteAnswered(m.prisma), 0);
    assert.equal(await sourceOf(loose.id), "DEFAULT");
  });

  it("applies an admin's answer to every exam, in each exam's own letters before the cutover", async () => {
    const one = await exam(["A"]);
    const two = await exam(["B"]);
    const [a, b] = [one.questions[0]!, two.questions[0]!];
    const id = await link([[a, identity], [b, swapped]]);
    await explain(one.id, 1);
    await explain(two.id, 1);
    await change(one.id, 1, "B");
    assert.deepEqual([await answerOf(a.id), await answerOf(b.id)], ["B", "A"]);
    const bank = await bankOf(id);
    assert.deepEqual([bank.answer, bank.answerSource, bank.status], ["B", "MANUAL", "OK"]);
    assert.equal(await explanations(), 0);
    const sources = await m.prisma.exam.findMany({ where: { id: { in: [one.id, two.id] } }, select: { id: true, answerSource: true } });
    assert.deepEqual(sources.map((e) => e.answerSource).sort(), ["AI", "MANUAL"]);
    assert.equal(sources.find((e) => e.id === one.id)!.answerSource, "MANUAL");
  });

  it("gives every row the same letters after the cutover", async () => {
    const [a, b] = [(await exam(["A"])).questions[0]!, (await exam(["A"])).questions[0]!];
    const id = await link([[a, identity], [b, swapped]], {}, true);
    await m.prisma.$transaction((tx) => m.write.setAnswer(tx, { examId: a.examId, number: 1, answer: "C" }));
    assert.deepEqual([await answerOf(a.id), await answerOf(b.id), (await bankOf(id)).answer], ["C", "C", "C"]);
  });

  it("confirms an answer waiting for review when the admin saves it unchanged", async () => {
    const one = await exam(["B"]);
    const two = await exam(["A"]);
    const [a, b] = [one.questions[0]!, two.questions[0]!];
    const id = await link([[a, identity], [b, identity]], { answer: "C", status: "NEEDS_REVIEW" });
    await explain(one.id, 1);
    await change(one.id, 1, "B");
    assert.deepEqual([await answerOf(b.id), (await bankOf(id)).answer, (await bankOf(id)).status], ["B", "B", "OK"]);
    assert.equal(await explanations(), 1); // đáp án của đề này không đổi nên lời giải của nó còn đúng
  });

  it("rewards an approved report once and closes the other reports of the same question", async () => {
    const one = await exam(["A"]);
    const two = await exam(["A"]);
    const [a, b] = [one.questions[0]!, two.questions[0]!];
    await link([[a, identity], [b, identity]]);
    const [u1, u2] = [await user(), await user()];
    const report = (userId: string, examId: string) => m.prisma.answerReport.create({ data: { userId, examId, questionNumber: 1, currentAnswer: "A", proposedAnswer: "B", reason: "because it is so" } });
    const r1 = await report(u1, one.id);
    const r2 = await report(u2, two.id);
    await m.reports.approve(admin, r1.id, { note: undefined });
    assert.deepEqual([await answerOf(a.id), await answerOf(b.id)], ["B", "B"]);
    const other = await m.prisma.answerReport.findUniqueOrThrow({ where: { id: r2.id } });
    assert.deepEqual([other.status, other.reward, other.reviewNote], ["REJECTED", 0, "Đáp án câu này đã được cập nhật"]);
    assert.equal(await m.prisma.walletTransaction.count({ where: { type: "REPORT_REWARD" } }), 1);
  });

  it("does not close reports when the admin edits an answer directly", async () => {
    const one = await exam(["A"]);
    await link([[one.questions[0]!, identity]]);
    const r = await m.prisma.answerReport.create({ data: { userId: await user(), examId: one.id, questionNumber: 1, currentAnswer: "A", proposedAnswer: "B", reason: "because it is so" } });
    await change(one.id, 1, "C");
    assert.equal((await m.prisma.answerReport.findUniqueOrThrow({ where: { id: r.id } })).status, "PENDING");
  });

  it("unlinks only the row an admin marks as a reference page, and every row when the subject changes", async () => {
    const one = await exam(["A", "B"]);
    const two = await exam(["A"]);
    const [a, b, c] = [one.questions[0]!, one.questions[1]!, two.questions[0]!];
    await link([[a, identity], [c, identity]]);
    await link([[b, identity]]);
    await change(one.id, 1, undefined, true);
    const linked = async () => (await m.prisma.examQuestion.findMany({ where: { bankQuestionId: { not: null } }, orderBy: { id: "asc" } })).map((q) => q.id);
    assert.deepEqual(await linked(), [b.id, c.id].sort((x, y) => x - y));
    await m.prisma.subject.createMany({ data: [{ code: "OTH101", name: "o" }] });
    await m.admin.update(admin, one.id, { subjectCode: "OTH101" });
    assert.deepEqual(await linked(), [c.id]);
    assert.deepEqual((await m.bank.verify()).problems, []);
  });

  it("writes an unlinked question as before", async () => {
    const one = await exam(["A"]);
    await explain(one.id, 1);
    await change(one.id, 1, "B");
    assert.deepEqual([await answerOf(one.questions[0]!.id), await explanations()], ["B", 0]);
  });

  // ----- AI giải đề
  const solve = (examId: string, answers: string[], source: "AI" | "FAILED" = "AI", references: number[] = []) => m.write.saveSolved(examId, answers, source, "r", references);

  it("blanks only the answers no other exam provides when an exam goes to AI", async () => {
    const one = await exam(["A", "A", "A"], "DEFAULT");
    const [a, b, c] = one.questions;
    await link([[a!, identity]], { answer: "B", answerSource: "MANUAL" });
    await link([[b!, identity]], { answer: "", answerSource: "DEFAULT" });
    await m.exams.markPending(one.id);
    assert.deepEqual([await answerOf(a!.id), await answerOf(b!.id), await answerOf(c!.id)], ["A", "", ""]);
  });

  it("takes the AI answer for its own questions and for questions nobody has answered", async () => {
    const one = await exam(["A", "", "A"], "PENDING");
    const two = await exam([""], "DEFAULT");
    const [a, b, c] = one.questions;
    const own = await link([[a!, identity]], { answer: "A", answerSource: "AI" });
    const empty = await link([[b!, identity], [two.questions[0]!, swapped]], { answer: "", answerSource: "DEFAULT" });
    await explain(one.id, 3);
    const r = await solve(one.id, ["C", "B", "A"]);
    assert.deepEqual([await answerOf(a!.id), await answerOf(b!.id), await answerOf(two.questions[0]!.id), await answerOf(c!.id)], ["C", "B", "A", "A"]);
    assert.deepEqual([(await bankOf(own)).answer, (await bankOf(empty)).answer, (await bankOf(empty)).answerSource], ["C", "B", "AI"]);
    assert.deepEqual([r.proposals, await explanations()], [0, 1]); // câu 3 không đổi đáp án nên giữ lời giải
    assert.equal((await m.prisma.exam.findUniqueOrThrow({ where: { id: one.id } })).answerSource, "AI");
  });

  it("keeps a shared or manual answer and only proposes a change", async () => {
    const one = await exam(["A", "A"], "DEFAULT");
    const two = await exam(["B", "C"], "MANUAL");
    const shared = await link([[one.questions[0]!, identity], [two.questions[0]!, identity]], { answer: "B", answerSource: "MANUAL" });
    const agreed = await link([[one.questions[1]!, identity], [two.questions[1]!, identity]], { answer: "C", answerSource: "AI" });
    await m.exams.markPending(one.id);
    const r = await solve(one.id, ["C", "C"]);
    assert.deepEqual([await answerOf(one.questions[0]!.id), await answerOf(two.questions[0]!.id), await answerOf(one.questions[1]!.id)], ["B", "B", "C"]);
    assert.deepEqual([(await bankOf(shared)).answer, (await bankOf(shared)).status, (await bankOf(agreed)).status, r.proposals], ["B", "NEEDS_REVIEW", "OK", 1]);
  });

  it("keeps shared answers when solving fails", async () => {
    const one = await exam(["", "A"], "PENDING");
    await link([[one.questions[0]!, identity]], { answer: "B", answerSource: "MANUAL" });
    await solve(one.id, ["", ""], "FAILED");
    const rows = await m.prisma.examQuestion.findMany({ where: { examId: one.id }, orderBy: { number: "asc" } });
    assert.deepEqual(rows.map((q) => q.answer), ["B", ""]); // câu 1 lấy lại đáp án kho, câu 2 trống như trước
  });

  it("unlinks a question the AI calls a reference page", async () => {
    const one = await exam(["A"], "PENDING");
    await link([[one.questions[0]!, identity]]);
    await solve(one.id, [""], "AI", [1]);
    const row = await m.prisma.examQuestion.findUniqueOrThrow({ where: { id: one.questions[0]!.id } });
    assert.deepEqual([row.bankQuestionId, row.isReference], [null, true]);
  });

  it("copies the topic a shared question already has instead of asking AI", async () => {
    const one = await exam(["A"]);
    await link([[one.questions[0]!, identity]], { topic: "Ch2" });
    await m.labeler.labelExam(one.id);
    assert.equal((await m.prisma.examQuestion.findUniqueOrThrow({ where: { id: one.questions[0]!.id } })).topic, "Ch2");
  });

  it("never writes other exams while the answer is waiting for review", async () => {
    const [x, y, z] = [await exam(["A"], "MANUAL"), await exam(["C"], "MANUAL"), await exam(["A"], "DEFAULT")];
    const [a, b, c] = [x.questions[0]!, y.questions[0]!, z.questions[0]!];
    const id = await link([[a, identity], [b, identity], [c, identity]], { answer: "", answerSource: "DEFAULT", status: "NEEDS_REVIEW" });
    await explain(x.id, 1);
    await m.exams.markPending(z.id);
    await solve(z.id, ["B"]);
    assert.deepEqual([await answerOf(a.id), await answerOf(b.id), await answerOf(c.id)], ["A", "C", "B"]);
    assert.deepEqual([(await bankOf(id)).answer, (await bankOf(id)).status, await explanations()], ["", "NEEDS_REVIEW", 1]);
  });

  it("never leaves a never-solved exam its placeholder when the shared answer is waiting for review", async () => {
    const [other, solved, failed] = [await exam(["C"], "MANUAL"), await exam(["A"], "DEFAULT"), await exam(["A"], "DEFAULT")];
    const [a, b, c] = [other.questions[0]!, solved.questions[0]!, failed.questions[0]!];
    const id = await link([[a, identity], [b, identity], [c, identity]], { answer: "C", answerSource: "MANUAL", status: "NEEDS_REVIEW" });
    await solve(solved.id, ["B"]); // admin bấm giải: không qua markPending
    await m.exams.markPending(failed.id);
    assert.equal(await answerOf(c.id), "");
    await solve(failed.id, [""], "FAILED");
    assert.deepEqual([await answerOf(a.id), await answerOf(b.id), await answerOf(c.id)], ["C", "B", ""]);
    assert.deepEqual([(await bankOf(id)).answer, (await bankOf(id)).status], ["C", "NEEDS_REVIEW"]);
  });

  it("does not refill an answer an admin cleared", async () => {
    const [one, two] = [await exam([""], "DEFAULT"), await exam([""], "MANUAL")];
    const id = await link([[one.questions[0]!, identity], [two.questions[0]!, identity]], { answer: "", answerSource: "MANUAL" });
    await solve(one.id, ["B"]);
    assert.deepEqual([await answerOf(one.questions[0]!.id), await answerOf(two.questions[0]!.id), (await bankOf(id)).answer, (await bankOf(id)).status], ["", "", "", "NEEDS_REVIEW"]);
  });

  /** Giữ khoá một câu kho lâu hơn hạn transaction mặc định (5 giây) trong lúc `work` chạy. */
  const whileBusy = async (bankId: number, work: () => Promise<unknown>) => {
    let locked!: () => void;
    const ready = new Promise<void>((resolve) => (locked = resolve));
    const busy = m.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM bank_questions WHERE id = ${bankId} FOR UPDATE`;
        locked();
        await new Promise((resolve) => setTimeout(resolve, 6500));
      },
      { timeout: 20_000 },
    );
    await ready;
    await Promise.all([work(), busy]);
  };

  it("waits for a busy database instead of losing the AI result", async () => {
    const one = await exam([""], "PENDING");
    const id = await link([[one.questions[0]!, identity]], { answer: "", answerSource: "DEFAULT" });
    await whileBusy(id, () => solve(one.id, ["B"]));
    assert.equal(await answerOf(one.questions[0]!.id), "B");
  });

  it("waits for a busy database instead of losing an admin's save", async () => {
    const one = await exam(["A"]);
    const id = await link([[one.questions[0]!, identity]]);
    await whileBusy(id, () => change(one.id, 1, "B"));
    assert.equal(await answerOf(one.questions[0]!.id), "B");
  });

  it("gives a topic to every exam of the question", async () => {
    const one = await exam(["A", "A"]);
    const two = await exam(["A"]);
    const id = await link([[one.questions[0]!, identity], [two.questions[0]!, identity]]);
    const ids = await m.prisma.$transaction((tx) => m.write.setTopic(tx, { examId: one.id, numbers: [1, 2], topic: "Ch1" }));
    assert.deepEqual(ids.sort(), [one.id, two.id].sort());
    assert.deepEqual((await m.prisma.examQuestion.findMany({ orderBy: { id: "asc" } })).map((q) => q.topic), ["Ch1", "Ch1", "Ch1"]);
    assert.equal((await bankOf(id)).topic, "Ch1");
  });
});
