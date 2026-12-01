import assert from "node:assert/strict";
import fs from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Người dùng không thấy đường dẫn kho ảnh: ảnh đi qua /exams/:id/questions/:number/image có kiểm quyền (TEST_DB=1).
const STORAGE = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-qimg-"));
process.env.STORAGE_DIR = STORAGE;
process.env.IMAGE_WATERMARK = "false";
const OWNER = "guest-owner-000000000001";
const STRANGER = "guest-other-000000000002";
const PICTURE = "exams/q1/images/Q1.webp";

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  app: (await import("../src/app")).createApp,
  exams: (await import("../src/services/exam.service")).examService,
  hub: await import("../src/realtime/hub"),
  links: await import("../src/utils/file-url"),
  jwt: await import("../src/utils/jwt"),
});

describe("question pictures (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Awaited<ReturnType<typeof load>>;
  let server: Server;
  let base = "";
  let examId = "";
  const bytes = Buffer.from("picture-bytes");
  const tokens: Record<string, string> = {};
  const users: Record<string, string> = {};

  const get = async (url: string, headers: Record<string, string> = {}) => {
    const res = await fetch(`${base}${url.replace(/^.*?(?=\/api\/v1\/)/, "")}`, { headers });
    return { status: res.status, body: Buffer.from(await res.arrayBuffer()) };
  };
  const guest = (id: string) => ({ "X-Guest-Id": id });
  const bearer = (name: string) => ({ Authorization: `Bearer ${tokens[name]}` });

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    fs.mkdirSync(path.join(STORAGE, "exams/q1/images"), { recursive: true });
    fs.writeFileSync(path.join(STORAGE, PICTURE), bytes);
    const exam = await m.prisma.exam.create({ data: { threadId: "q1", title: "TST101 q1", sourceUrl: "", totalQuestions: 1, answerSource: "MANUAL", questions: { create: [{ number: 1, name: "Q1", imagePath: PICTURE, sourceImage: "", answer: "A" }] } } });
    examId = exam.id;
    await m.prisma.userExam.create({ data: { guestId: OWNER, examId } });
    for (const [name, role] of [["member", "USER"], ["admin", "ADMIN"]] as const) {
      const user = await m.prisma.user.create({ data: { email: `${name}@example.invalid`, fullName: name, password: "x", role } });
      users[name] = user.id;
      tokens[name] = m.jwt.signToken(user.id);
    }
    await m.prisma.userExam.create({ data: { userId: users.member!, examId } });
    server = m.app().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    server?.close();
    await m?.prisma.$disconnect();
    await db?.drop();
    fs.rmSync(STORAGE, { recursive: true, force: true });
  });

  it("gives the exam and its live updates picture links that do not contain the stored path", async () => {
    const detail = await m.exams.getDetail({ owner: { guestId: OWNER }, isAdmin: false }, examId);
    const live = await m.hub.questionsPayload(examId);
    for (const q of [(detail as { questions: { imageUrl: string }[] }).questions[0]!, live!.questions[0]!]) {
      assert.match(q.imageUrl, new RegExp(`^/api/v1/exams/${examId}/questions/1/image\\?v=[0-9a-f]{8}$`));
    }
  });

  it("serves the picture to the owner, and to nobody else", async () => {
    const url = `/api/v1/exams/${examId}/questions/1/image`;
    const own = await get(url, guest(OWNER));
    assert.deepEqual([own.status, own.body.equals(bytes)], [200, true]);
    assert.equal((await get(url, bearer("admin"))).status, 200);
    assert.equal((await get(url, guest(STRANGER))).status, 404);
    assert.equal((await get(url)).status, 401);
    assert.equal((await get(`/api/v1/exams/${examId}/questions/2/image`, guest(OWNER))).status, 404);
  });

  it("keeps the stored path for admins only, even for someone who owns the exam", async () => {
    assert.equal((await get(`/api/v1/files/${PICTURE}`, guest(OWNER))).status, 404);
    assert.equal((await get(`/api/v1/files/${PICTURE}`, bearer("member"))).status, 404);
    assert.equal((await get(`/api/v1/files/${PICTURE}`, bearer("admin"))).status, 200);
  });

  it("lets a signed link through for the question and viewer it was made for only", async () => {
    const q = { number: 1, imagePath: PICTURE };
    const open = m.links.signedQuestionImageUrl(examId, q, Date.now() + 60_000);
    assert.equal((await get(open, guest(STRANGER))).status, 200);
    assert.equal((await get(open.replace(/s=[0-9a-f]{4}/, "s=0000"), guest(STRANGER))).status, 404);
    assert.equal((await get(open.replace("/questions/1/", "/questions/2/"), guest(STRANGER))).status, 404);
    const bound = m.links.signedQuestionImageUrl(examId, q, Date.now() + 60_000, users.member);
    assert.equal((await get(bound, bearer("member"))).status, 200);
    assert.equal((await get(bound, guest(STRANGER))).status, 404);
  });
});
