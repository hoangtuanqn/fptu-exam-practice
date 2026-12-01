import assert from "node:assert/strict";
import fs from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import sharp from "sharp";
import { createThrowawayDb, DB_SKIP_REASON, DB_TESTS_ENABLED, type ThrowawayDb } from "./helpers/test-db";

// Ảnh đề trả cho người xem được chèn mã mờ của chính người đó (bật bằng IMAGE_WATERMARK), tra ngược được ra tài khoản (TEST_DB=1).
const STORAGE = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-mark-"));
process.env.STORAGE_DIR = STORAGE;
process.env.IMAGE_WATERMARK = "true";
const ONE = "guest-owner-000000000001";
const TWO = "guest-owner-000000000002";
const PICTURE = "exams/w1/images/Q1.webp";

const load = async () => ({
  prisma: (await import("../src/configs/prisma")).prisma,
  app: (await import("../src/app")).createApp,
  mark: (await import("../src/services/image-watermark.service")).imageWatermarkService,
});

describe("image watermark (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Awaited<ReturnType<typeof load>>;
  let server: Server;
  let base = "";
  let original: Buffer;
  let userId = "";

  const get = async (rel: string, guest: string) => {
    const res = await fetch(`${base}/api/v1/files/${rel}`, { headers: { "X-Guest-Id": guest } });
    return { status: res.status, type: res.headers.get("content-type"), body: Buffer.from(await res.arrayBuffer()) };
  };
  const pixels = (image: Buffer) => sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  /** Độ lệch so với ảnh trắng gốc: điểm lệch lớn nhất và tỷ lệ điểm bị đổi rõ. */
  const difference = async (image: Buffer) => {
    const { data, info } = await pixels(image);
    let max = 0;
    let touched = 0;
    for (const v of data) {
      const d = 255 - v;
      if (d > max) max = d;
      if (d > 4) touched++;
    }
    return { width: info.width, height: info.height, max, share: touched / data.length };
  };

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    original = await sharp({ create: { width: 1200, height: 600, channels: 3, background: "#fff" } }).webp({ lossless: true }).toBuffer();
    fs.mkdirSync(path.join(STORAGE, "exams/w1/images"), { recursive: true });
    fs.writeFileSync(path.join(STORAGE, PICTURE), original);
    const exam = await m.prisma.exam.create({ data: { threadId: "w1", title: "TST101 w1", sourceUrl: "", totalQuestions: 1, questions: { create: [{ number: 1, name: "Q1", imagePath: PICTURE, sourceImage: "" }] } } });
    for (const guestId of [ONE, TWO]) await m.prisma.userExam.create({ data: { guestId, examId: exam.id } });
    userId = (await m.prisma.user.create({ data: { email: "w@example.invalid", fullName: "w", password: "x" } })).id;
    server = m.app().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    server?.close();
    await m?.prisma.$disconnect();
    await db?.drop();
    fs.rmSync(STORAGE, { recursive: true, force: true });
  });

  it("sends each viewer a faintly marked picture of the same size, never the stored file", async () => {
    const [a, b] = [await get(PICTURE, ONE), await get(PICTURE, TWO)];
    assert.deepEqual([a.status, a.type, b.status], [200, "image/webp", 200]);
    assert.ok(!a.body.equals(original) && !a.body.equals(b.body));
    const d = await difference(a.body);
    assert.deepEqual([d.width, d.height], [1200, 600]);
    assert.ok(d.share > 0.002 && d.share < 0.2, `share ${d.share}`); // có dấu, nhưng thưa
    assert.ok(d.max > 4 && d.max <= 40, `max ${d.max}`); // mờ: không che chữ
    assert.ok(fs.readFileSync(path.join(STORAGE, PICTURE)).equals(original));
  });

  it("makes a viewer's picture once and serves the same bytes again", async () => {
    const [a, again] = [await get(PICTURE, ONE), await get(PICTURE, ONE)];
    assert.ok(a.body.equals(again.body));
  });

  it("draws a new picture when the stored file changes", async () => {
    const before_ = await get(PICTURE, ONE);
    fs.writeFileSync(path.join(STORAGE, PICTURE), await sharp({ create: { width: 800, height: 400, channels: 3, background: "#fff" } }).webp().toBuffer());
    const after_ = await get(PICTURE, ONE);
    assert.deepEqual([(await difference(after_.body)).width, before_.body.equals(after_.body)], [800, false]);
    fs.writeFileSync(path.join(STORAGE, PICTURE), original);
  });

  it("still sends the picture when it cannot be processed", async () => {
    fs.writeFileSync(path.join(STORAGE, PICTURE), "not a picture");
    const res = await get(PICTURE, ONE);
    assert.deepEqual([res.status, res.body.toString()], [200, "not a picture"]);
    fs.writeFileSync(path.join(STORAGE, PICTURE), original);
  });

  it("keeps refusing a viewer without the exam", async () => {
    assert.equal((await get(PICTURE, "guest-stranger-000000001")).status, 404);
  });

  it("traces a code back to the account or guest that saw the picture", async () => {
    const guestCode = m.mark.codeFor({ guestId: ONE });
    const userCode = m.mark.codeFor({ userId });
    assert.match(guestCode, /^FP-[0-9A-F]{8}$/);
    assert.notEqual(guestCode, userCode);
    assert.deepEqual(await m.mark.findViewer(userCode.toLowerCase()), { userId, email: "w@example.invalid" });
    assert.deepEqual(await m.mark.findViewer(guestCode), { guestId: ONE });
    assert.equal(await m.mark.findViewer("FP-00000000"), null);
  });
});
