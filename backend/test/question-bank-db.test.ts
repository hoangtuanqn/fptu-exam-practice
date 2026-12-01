import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Kho câu hỏi với MySQL thật trên database dùng một lần (TEST_DB=1). Module đụng DB được import động sau khi đổi DATABASE_URL.
const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  bank: (await import("../src/services/question-bank.service")).questionBankService,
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
});
