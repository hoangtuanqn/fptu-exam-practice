import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Ai mở được gì của Bí Kíp FE: khách chỉ đọc bài chương học thử đã xuất bản (TEST_DB=1).
const GUEST = "guest-reader-0000000001";
const UNKNOWN = "01900000-0000-7000-8000-000000000000";

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  app: (await import("../src/app")).createApp,
  jwt: await import("../src/utils/jwt"),
});

describe("lesson access (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Awaited<ReturnType<typeof load>>;
  let server: Server;
  let base = "";
  const ids = { free: "", paid: "", extra: "", draft: "" };
  const tokens: Record<string, string> = {};

  const call = async (url: string, who?: string, method = "GET") => {
    const headers: Record<string, string> = !who ? {} : tokens[who] ? { Authorization: `Bearer ${tokens[who]}` } : { "X-Guest-Id": who };
    const res = await fetch(url.startsWith("http") ? url : `${base}/api/v1/lessons${url}`, { method, headers });
    return { status: res.status, headers: res.headers, data: ((await res.json().catch(() => null)) as { data?: any } | null)?.data }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    const make = async (slug: string, chapter: number, published: boolean) =>
      (await m.prisma.lesson.create({ data: { subjectCode: "TST101", chapter, slug, position: 1, title: slug, content: `body-${slug} ![F](slide:p1.webp)`, published } })).id;
    ids.free = await make("free", 1, true);
    ids.paid = await make("paid", 2, true);
    ids.extra = await make("extra", 0, true);
    ids.draft = await make("draft", 1, false);
    const bank = await m.prisma.bankQuestion.create({ data: { subjectCode: "TST101", matchKey: "a".repeat(40), imagePath: "bank/TST101/q.webp", answer: "B", stem: "s", options: [], chooseCount: 1 } });
    await m.prisma.lessonQuestion.create({ data: { lessonId: ids.free, bankQuestionId: bank.id, position: 1 } });
    for (const role of ["USER", "ADMIN"] as const) {
      const user = await m.prisma.user.create({ data: { email: `${role}@example.invalid`, fullName: role, password: "x", role } });
      tokens[role] = m.jwt.signToken(user.id);
    }
    server = m.app().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    server?.close();
    await m?.prisma.$disconnect();
    await db?.drop();
  });

  it("lets a guest read a published free-chapter lesson, with nothing about answers or users", async () => {
    const { status, data, headers } = await call(`/${ids.free}`, GUEST);
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(data).sort(), ["chapter", "content", "id", "nextId", "questionCount", "subject", "title"]);
    assert.deepEqual([data.questionCount, data.nextId], [1, ids.paid]); // nextId skips the draft
    assert.ok(headers.get("ratelimit-limit") ?? headers.get("ratelimit-policy"), "guests stay rate limited");
  });

  it("signs guest pictures for at least a year, with a link that stays the same", async () => {
    const link = async () => /\]\(([^)]+)\)/.exec((await call(`/${ids.free}`, GUEST)).data.content)![1]!;
    const url = new URL(await link(), base);
    assert.ok(Number(url.searchParams.get("e")) > Date.now() + 364 * 86_400_000);
    assert.equal(new URL(await link(), base).href, url.href);
    const member = new URL(/\]\(([^)]+)\)/.exec((await call(`/${ids.free}`, "USER")).data.content)![1]!, base);
    assert.ok(Number(member.searchParams.get("e")) < Date.now() + 2 * 3_600_000);
  });

  it("answers a guest the same way for paid, draft and unknown lessons", async () => {
    for (const id of [ids.paid, ids.extra, ids.draft, UNKNOWN]) {
      const res = await call(`/${id}`, GUEST);
      assert.deepEqual([res.status, res.data], [401, undefined], id);
    }
    assert.equal((await call(`/${ids.free}`)).status, 401); // no guest id, no token
  });

  it("keeps practice, answers and purchase behind sign-in", async () => {
    for (const path of [`/${ids.free}/practice`, `/${ids.free}/chapter-practice`, `/${ids.free}/questions/1/answer`]) {
      assert.equal((await call(path, GUEST)).status, 401, path);
    }
    assert.equal((await call(`/subjects/TST101/purchase`, GUEST, "POST")).status, 401);
  });

  it("keeps the member and admin rules", async () => {
    const statuses = async (who: string) => Promise.all([ids.free, ids.paid, ids.extra, ids.draft, UNKNOWN].map(async (id) => (await call(`/${id}`, who)).status));
    assert.deepEqual(await statuses("USER"), [200, 403, 403, 404, 404]);
    assert.deepEqual(await statuses("ADMIN"), [200, 200, 200, 200, 404]);
    assert.equal((await fetch(`${base}/api/v1/lessons/${ids.free}`, { headers: { Authorization: "Bearer broken", "X-Guest-Id": GUEST } })).status, 401);
  });
});
