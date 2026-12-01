import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Đáp án không đi kèm dữ liệu đề: chỉ trả từng câu một khi người học xem câu đó, chấm bài ở máy chủ (TEST_DB=1).
const OWNER = "guest-owner-000000000001";
const STRANGER = "guest-other-000000000002";

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  app: (await import("../src/app")).createApp,
  hub: await import("../src/realtime/hub"),
  links: await import("../src/utils/file-url"),
  jwt: await import("../src/utils/jwt"),
});

describe("hidden answers (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Awaited<ReturnType<typeof load>>;
  let server: Server;
  let base = "";
  let examId = "";
  let pendingId = "";
  const tokens: Record<string, string> = {};

  type Res = { status: number; data: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const call = async (url: string, who: string, body?: unknown): Promise<Res> => {
    const headers: Record<string, string> = tokens[who] ? { Authorization: `Bearer ${tokens[who]}` } : { "X-Guest-Id": who };
    const res = await fetch(`${base}/api/v1${url}`, { method: body ? "POST" : "GET", headers: { ...headers, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: ((await res.json().catch(() => null)) as { data?: unknown } | null)?.data };
  };
  /** Mọi chữ cái đáp án có trong dữ liệu trả về, ở bất kỳ trường đáp án nào. */
  const letters = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.flatMap(letters);
    if (!value || typeof value !== "object") return [];
    return Object.entries(value).flatMap(([key, v]) => (/^(correct|answer|correctAnswers)$/.test(key) && (typeof v === "string" || Array.isArray(v)) ? [v].flat().map(String) : letters(v)));
  };
  const reveal = (id: string, number: number, who: string, query = "") => call(`/exams/${id}/questions/${number}/answer${query}`, who);

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    const make = async (threadId: string, answerSource: "MANUAL" | "PENDING") =>
      (
        await m.prisma.exam.create({
          data: {
            threadId,
            title: `TST101 ${threadId}`,
            subjectCode: "TST101",
            sourceUrl: "",
            totalQuestions: 3,
            answerSource,
            questions: { create: ["B", "A C", ""].map((answer, i) => ({ number: i + 1, name: `Q${i + 1}`, imagePath: `exams/${threadId}/images/Q${i + 1}.webp`, sourceImage: "", answer })) },
          },
        })
      ).id;
    examId = await make("h1", "MANUAL");
    pendingId = await make("h2", "PENDING");
    await m.prisma.userExam.create({ data: { guestId: OWNER, examId } });
    await m.prisma.userExam.create({ data: { guestId: OWNER, examId: pendingId } });
    for (const name of ["member", "other"]) {
      const user = await m.prisma.user.create({ data: { email: `${name}@example.invalid`, fullName: name, password: "x" } });
      tokens[name] = m.jwt.signToken(user.id);
      if (name === "member") await m.prisma.userExam.create({ data: { userId: user.id, examId } });
    }
    server = m.app().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    server?.close();
    await m?.prisma.$disconnect();
    await db?.drop();
  });

  it("sends the exam with the shape of each question but no letters", async () => {
    const { status, data } = await call(`/exams/${examId}`, OWNER);
    assert.equal(status, 200);
    assert.deepEqual(letters(data), []);
    assert.deepEqual(data.questions.map((q: { graded: boolean; multiple: boolean }) => [q.graded, q.multiple]), [[true, false], [true, true], [false, false]]);
  });

  it("keeps letters out of the answer status request and the live event", async () => {
    const polled = await call(`/exams/${examId}/answers`, OWNER);
    assert.deepEqual([polled.status, letters(polled.data), polled.data.answers[1].multiple], [200, [], true]);
    assert.deepEqual(letters(await m.hub.examPayload(examId)), []);
  });

  it("reveals one question at a time to whoever has the exam", async () => {
    assert.deepEqual((await reveal(examId, 2, OWNER)).data, { number: 2, correct: ["A", "C"] });
    assert.deepEqual((await reveal(examId, 1, "member")).data, { number: 1, correct: ["B"] });
    assert.equal((await reveal(examId, 1, STRANGER)).status, 404);
    assert.equal((await reveal(examId, 9, OWNER)).status, 404);
  });

  it("shows nothing while the exam has no real answers yet", async () => {
    assert.deepEqual((await reveal(pendingId, 1, OWNER)).data, { number: 1, correct: [] });
  });

  it("opens a signed link for its own question only", async () => {
    const query = `?${m.links.signedAnswerQuery(examId, 1, Date.now() + 60_000)}`;
    assert.deepEqual((await reveal(examId, 1, STRANGER, query)).data, { number: 1, correct: ["B"] });
    assert.equal((await reveal(examId, 2, STRANGER, query)).status, 404);
  });

  it("grades on the server and says only right or wrong", async () => {
    const { status, data } = await call(`/exams/${examId}/grade`, OWNER, { answers: { "1": ["B"], "2": ["A"] } });
    assert.equal(status, 200);
    assert.deepEqual(data.items, [{ number: 1, outcome: "correct" }, { number: 2, outcome: "wrong" }, { number: 3, outcome: "ungraded" }]);
    assert.deepEqual((await call(`/exams/${examId}/grade`, OWNER, { answers: {}, only: [2] })).data.items, [{ number: 2, outcome: "skipped" }]);
    assert.equal((await call(`/exams/${examId}/grade`, STRANGER, { answers: {} })).status, 404);
  });

  it("keeps letters out of a submitted attempt, and gives them back one question at a time to its owner", async () => {
    const sent = await call(`/exams/${examId}/attempts`, "member", { mode: "EXAM", durationSec: 5, answers: { "1": ["A"] } });
    assert.equal(sent.status, 201);
    assert.deepEqual(letters(sent.data.details), []);
    assert.equal(sent.data.details[0].outcome, "wrong");
    const read = await call(`/attempts/${sent.data.id}`, "member");
    assert.deepEqual(letters(read.data.details), []);
    assert.deepEqual((await call(`/attempts/${sent.data.id}/questions/1/answer`, "member")).data, { number: 1, correct: ["B"] });
    assert.equal((await call(`/attempts/${sent.data.id}/questions/1/answer`, "other")).status, 404);
  });

  it("keeps letters out of the wrong-answer queue and the saved list", async () => {
    const queue = await call(`/review/queue?all=1`, "member");
    assert.equal(queue.status, 200);
    assert.deepEqual(letters(queue.data), []);
    await fetch(`${base}/api/v1/saved-questions`, { method: "POST", headers: { Authorization: `Bearer ${tokens.member}`, "Content-Type": "application/json" }, body: JSON.stringify({ examId, questionNumber: 2 }) });
    const saved = await fetch(`${base}/api/v1/saved-questions`, { headers: { Authorization: `Bearer ${tokens.member}` } });
    const body = (await saved.json()) as { data: { multiple: boolean; graded: boolean }[] };
    assert.deepEqual([letters(body.data), body.data[0]?.graded, body.data[0]?.multiple], [[], true, true]);
  });
});
