import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Lời giải và lượt mua đi theo câu kho: mua một lần xem ở mọi đề (TEST_DB=1). AI tắt: mọi lời giải đã lưu sẵn.
process.env.ANTHROPIC_API_KEY = "";

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  service: (await import("../src/services/explanation.service")).explanationService,
  wallet: (await import("../src/services/wallet.service")).walletService,
  settings: (await import("../src/repositories/setting.repository")).settingRepository,
});
type Mods = Awaited<ReturnType<typeof load>>;
const PRICE = 20;
const PICTURE = "bank/TST101/1-abcdef01.webp";

describe("question bank explanations (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Mods;
  let n = 0;
  let one = "";
  let two = "";
  let other = "";
  let userId = "";

  const actor = () => ({ owner: { userId }, isAdmin: false });
  const explain = (examId: string, number: number) => m.service.explain(actor(), userId, examId, number);
  const balance = async () => (await m.prisma.user.findUniqueOrThrow({ where: { id: userId } })).balance;
  const saved = (examId: string, questionNumber: number, content = `giải ${examId}:${questionNumber}`) => m.prisma.questionExplanation.create({ data: { examId, questionNumber, content, model: "m" } });
  /** Đề hai câu: câu 1 dùng chung (cùng ảnh sau chuyển đổi), câu 2 riêng. */
  const exam = async (sharedAnswer: string) => {
    const t = `e${++n}`;
    return m.prisma.exam.create({
      data: { threadId: t, title: `TST101 ${t}`, sourceUrl: "", subjectCode: "TST101", answerSource: "MANUAL", totalQuestions: 2, questions: { create: [{ number: 1, name: "Q1", imagePath: PICTURE, sourceImage: "", answer: sharedAnswer }, { number: 2, name: "Q2", imagePath: `exams/${t}/images/Q2.webp`, sourceImage: "", answer: "A" }] } },
      include: { questions: true },
    });
  };

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    await m.settings.setMany({ "promo.freeTrials": "0" });
  });
  beforeEach(async () => {
    await m.prisma.exam.deleteMany();
    await m.prisma.bankQuestion.deleteMany();
    userId = (await m.prisma.user.create({ data: { email: `x${++n}@example.invalid`, fullName: "x", password: "x" } })).id;
    await m.prisma.$transaction((tx) => m.wallet.applyChange(tx, { userId, amount: 1000, type: "ADMIN_ADJUST", note: "t" }));
    const [a, b, c] = [await exam("A"), await exam("A"), await exam("B")];
    [one, two, other] = [a.id, b.id, c.id];
    const bank = await m.prisma.bankQuestion.create({ data: { subjectCode: "TST101", matchKey: `k${n}`, imagePath: PICTURE, answer: "A", answerSource: "MANUAL", stem: "s", options: ["x", "y"], chooseCount: 1 } });
    await m.prisma.examQuestion.updateMany({ where: { examId: { in: [one, two, other] }, number: 1 }, data: { bankQuestionId: bank.id } });
    for (const examId of [one, two, other]) await m.prisma.userExam.create({ data: { userId, examId } });
  });
  after(async () => {
    await m?.prisma.$disconnect();
    await db?.drop();
  });

  it("shows the explanation written in one exam in another exam of the same question", async () => {
    await saved(one, 1, "lời giải chung");
    assert.equal((await explain(two, 1)).content, "lời giải chung");
  });

  it("does not share an explanation with a row that shows another answer", async () => {
    await saved(one, 1);
    await assert.rejects(explain(other, 1), /chưa khả dụng/); // không có bản dùng được, mà AI đang tắt
    assert.equal(await balance(), 1000);
  });

  it("charges a shared question once, whichever exam it is opened from", async () => {
    await saved(one, 1);
    await saved(one, 2);
    await saved(two, 2);
    assert.equal((await explain(one, 1)).charged, PRICE);
    assert.deepEqual((await m.service.info(actor(), userId, two)).purchased, [1]);
    assert.equal((await explain(two, 1)).charged, 0);
    assert.equal(await balance(), 1000 - PRICE);
    assert.equal((await explain(two, 2)).charged, PRICE); // câu riêng vẫn tính tiền
  });

  it("makes an unlocked exam's shared questions free elsewhere and cheaper to unlock", async () => {
    await saved(one, 1);
    const before = (await m.service.info(actor(), userId, two)).bundle;
    const bundle = (await m.service.info(actor(), userId, one)).bundle;
    await m.settings.setMany({ "ai.anthropicApiKey": "test-key" }); // mở khóa cần AI sẵn sàng; không câu nào gọi AI
    await m.service.unlock(actor(), userId, one, bundle.price);
    const after_ = (await m.service.info(actor(), userId, two)).bundle;
    assert.deepEqual([before.remaining, after_.remaining], [2, 1]);
    assert.ok(after_.price < before.price);
    assert.equal((await explain(two, 1)).charged, 0);
  });

  it("charges at most once when two exams open the question at the same moment", async () => {
    await saved(one, 1);
    const results = await Promise.all([explain(one, 1), explain(two, 1)]);
    assert.deepEqual(results.map((r) => r.charged).sort((a, b) => a - b), [0, PRICE]);
    assert.equal(await balance(), 1000 - PRICE);
  });
});
