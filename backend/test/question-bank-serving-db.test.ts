import assert from "node:assert/strict";
import fs from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import sharp from "sharp";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Ảnh dùng chung trong bank/: chỉ người có đề dùng ảnh đó (hoặc admin) tải được, và không thao tác nào xoá nó.
const STORAGE = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-serve-"));
process.env.STORAGE_DIR = STORAGE;

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  app: (await import("../src/app")).createApp,
  upload: (await import("../src/services/admin.exam-upload.service")).adminExamUploadService,
  admin: (await import("../src/services/admin.exam.service")).adminExamService,
});

const SHARED = "bank/TST101/1-abcdef01.webp";
const UNUSED = "bank/TST101/2-abcdef02.webp";
const OWNER = "guest-owner-000000000001";
const STRANGER = "guest-stranger-000000001";

describe("question bank pictures (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Awaited<ReturnType<typeof load>>;
  let server: Server;
  let base = "";
  let webp: Buffer;
  let admin = "";
  const ids: Record<string, string> = {};
  const write = (rel: string, data: Buffer) => {
    fs.mkdirSync(path.dirname(path.join(STORAGE, rel)), { recursive: true });
    fs.writeFileSync(path.join(STORAGE, rel), data);
  };
  const exists = (rel: string) => fs.existsSync(path.join(STORAGE, rel));
  const get = (rel: string, guest?: string) => fetch(`${base}/api/v1/files/${rel}`, { headers: guest ? { "X-Guest-Id": guest } : {} }).then((r) => r.status);

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    webp = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#fff" } }).webp().toBuffer();
    write(SHARED, webp);
    write(UNUSED, webp);
    admin = (await m.prisma.user.create({ data: { email: "admin@example.invalid", fullName: "admin", password: "x", role: "ADMIN" } })).id;
    for (const t of ["a", "b"]) {
      write(`exams/${t}/images/Q2.webp`, webp);
      const e = await m.prisma.exam.create({
        data: {
          threadId: t,
          title: `TST101 ${t}`,
          sourceUrl: "",
          subjectCode: "TST101",
          totalQuestions: 2,
          questions: { create: [{ number: 1, name: "Q1", imagePath: SHARED, sourceImage: "" }, { number: 2, name: "Q2", imagePath: `exams/${t}/images/Q2.webp`, sourceImage: "" }] },
        },
      });
      ids[t] = e.id;
    }
    await m.prisma.userExam.create({ data: { guestId: OWNER, examId: ids.a! } });
    server = m.app().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    server?.close();
    await m?.prisma.$disconnect();
    await db?.drop();
    fs.rmSync(STORAGE, { recursive: true, force: true });
  });

  it("serves a bank picture only to someone who has an exam that uses it", async () => {
    const question = (guest: string) => fetch(`${base}/api/v1/exams/${ids.a}/questions/1/image`, { headers: { "X-Guest-Id": guest } }).then((r) => r.status);
    assert.deepEqual([await question(OWNER), await question(STRANGER)], [200, 404]);
    assert.equal(await get(SHARED, OWNER), 404); // đường theo tên tệp chỉ còn cho admin
    for (const [who, rel] of [[STRANGER, SHARED], [undefined, SHARED], [OWNER, UNUSED], [STRANGER, `exams/a/../../${SHARED}`], [undefined, "BANK/TST101/1-abcdef01.webp"], [undefined, "%62ank/TST101/1-abcdef01.webp"]] as const) {
      const status = await get(rel, who);
      assert.ok(status === 404 || status === 401, `${who} ${rel} -> ${status}`);
    }
  });

  it("lets the admin read a used bank picture, and nobody an unused one", async () => {
    const { examService } = await import("../src/services/exam.service");
    const actor = { owner: { userId: admin }, isAdmin: true };
    await examService.assertBankFileAccess(actor, SHARED);
    await assert.rejects(examService.assertBankFileAccess(actor, UNUSED));
  });

  it("keeps the shared file when one exam gets a new picture, and removes that exam's own old one", async () => {
    await m.upload.updateImages(admin, ids.a!, { answers: undefined } as never, [{ buffer: webp, originalname: "Q1.webp" }, { buffer: webp, originalname: "Q2.webp" }]);
    assert.deepEqual([exists(SHARED), exists("exams/a/images/Q2.webp")], [true, false]);
  });

  it("keeps the shared file when an exam is deleted", async () => {
    await m.admin.remove(admin, ids.b!);
    assert.deepEqual([exists(SHARED), exists("exams/b/images/Q2.webp")], [true, false]);
  });
});
