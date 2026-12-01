import assert from "node:assert/strict";
import fs from "node:fs";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Chỉ ảnh đại diện tải được tự do; mọi thứ khác trong storage phải qua đường có kiểm quyền (TEST_DB=1).
const STORAGE = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-public-"));
process.env.STORAGE_DIR = STORAGE;
const OWNER = "guest-owner-000000000001";
const STRANGER = "guest-stranger-000000001";

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  app: (await import("../src/app")).createApp,
  exams: (await import("../src/services/exam.service")).examService,
});

describe("public files (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Awaited<ReturnType<typeof load>>;
  let server: Server;
  let port = 0;
  let examId = "";
  let ids: number[] = [];

  const write = (rel: string) => {
    fs.mkdirSync(path.dirname(path.join(STORAGE, rel)), { recursive: true });
    fs.writeFileSync(path.join(STORAGE, rel), rel);
  };
  // http.request giữ nguyên đường dẫn (fetch tự gộp "..", làm mất phép thử đi đường vòng)
  const get = (url: string, guest?: string) =>
    new Promise<number>((resolve, reject) => {
      const u = url.startsWith("http") ? url.slice(url.indexOf("/api/")) : url;
      request({ host: "127.0.0.1", port, path: u, headers: guest ? { "X-Guest-Id": guest } : {} }, (res) => {
        res.resume();
        resolve(res.statusCode!);
      })
        .on("error", reject)
        .end();
    });
  const files = (rel: string) => get(`/api/v1/files/${rel}`);

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    for (const rel of ["avatars/a.webp", "pe/1.zip", "pe/1.json", "contributions/x/001.webp", "flashcards/PRO192/Q1.webp", "comments/e/x.pdf", "other/note.txt", "exams/t1/files/paper.pdf", "exams/t1/files/answers.pdf"]) write(rel);
    const exam = await m.prisma.exam.create({ data: { threadId: "t1", title: "TST101 t1", sourceUrl: "", subjectCode: "TST101", totalQuestions: 0, answerSource: "MANUAL", attachments: { create: [{ name: "paper.pdf", filePath: "exams/t1/files/paper.pdf", mime: "application/pdf", sizeBytes: 1, sourceUrl: "" }, { name: "answers.pdf", filePath: "exams/t1/files/answers.pdf", mime: "application/pdf", sizeBytes: 1, sourceUrl: "" }] } }, include: { attachments: { orderBy: { id: "asc" } } } });
    examId = exam.id;
    ids = exam.attachments.map((a) => a.id);
    await m.prisma.userExam.create({ data: { guestId: OWNER, examId } });
    server = m.app().listen(0);
    port = (server.address() as AddressInfo).port;
  });
  after(async () => {
    server?.close();
    await m?.prisma.$disconnect();
    await db?.drop();
    fs.rmSync(STORAGE, { recursive: true, force: true });
  });

  it("serves avatars to anyone", async () => {
    assert.equal(await files("avatars/a.webp"), 200);
  });

  it("serves nothing else from storage, however the path is written", async () => {
    for (const rel of ["pe/1.zip", "pe/1.json", "PE/1.zip", "p%65/1.zip", "contributions/x/001.webp", "flashcards/PRO192/Q1.webp", "comments/e/x.pdf", "other/note.txt", "avatars/../pe/1.zip", "avatars/%2e%2e/pe/1.zip", "avatars%2f..%2fpe%2f1.zip", "avatars/..%5cpe%5c1.zip", "%E0%A4%A"]) {
      const status = await files(rel);
      assert.ok([400, 401, 403, 404].includes(status), `${rel} -> ${status}`);
    }
    assert.equal(await get("/API/V1/FILES/pe/1.zip"), 404);
  });

  it("gives an attachment only to a viewer of the exam or through the link the app handed out", async () => {
    const bare = `/api/v1/exams/${examId}/attachments/${ids[0]}`;
    assert.equal(await get(bare), 401);
    assert.equal(await get(bare, STRANGER), 404);
    assert.equal(await get(bare, OWNER), 200);

    const detail = await m.exams.getDetail({ owner: { guestId: OWNER }, isAdmin: false }, examId);
    const signed = detail.attachments[0]!.url.slice(detail.attachments[0]!.url.indexOf("/api/"));
    assert.equal(await get(signed), 200); // thẻ liên kết thường, không kèm danh tính
    assert.equal(await get(`${signed}&download=1`), 200);
    assert.equal(await get(signed.replace(/s=([0-9a-f])/, (_, c: string) => `s=${c === "0" ? "1" : "0"}`)), 401);
    assert.equal(await get(signed.replace(`/attachments/${ids[0]}`, `/attachments/${ids[1]}`)), 401); // chữ ký chỉ cho đúng một tệp
    assert.equal(await get(signed.replace(/e=\d+/, "e=1000")), 401);
  });
});
