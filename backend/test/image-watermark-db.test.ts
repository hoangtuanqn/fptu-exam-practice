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
  stamp: (await import("../src/utils/watermark")).stampImage,
});

describe("image watermark (throwaway MySQL)", { skip: DB_TESTS_ENABLED ? false : DB_SKIP_REASON }, () => {
  let db: ThrowawayDb;
  let m: Awaited<ReturnType<typeof load>>;
  let server: Server;
  let base = "";
  let original: Buffer;
  let userId = "";
  let examId = "";

  const get = async (rel: string, guest: string) => {
    const res = await fetch(`${base}/api/v1/exams/${rel === PICTURE ? examId : "missing"}/questions/1/image`, { headers: { "X-Guest-Id": guest } });
    return { status: res.status, type: res.headers.get("content-type"), body: Buffer.from(await res.arrayBuffer()) };
  };
  const pixels = (image: Buffer) => sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  /** Những điểm bị dấu làm đổi: so với chính ảnh đó nén lại y như lúc đóng dấu, nên nhiễu nén không tính. */
  const changes = async (stamped: Buffer, source: Buffer) => {
    const [x, y] = [await pixels(stamped), await pixels(await sharp(source).webp({ quality: 82, effort: 2 }).toBuffer())];
    const { width, height, channels } = x.info;
    const points: { x: number; y: number; d: number }[] = [];
    for (let i = 0; i < x.data.length; i += channels) {
      const d = Math.abs(x.data[i]! - y.data[i]!);
      if (d > 4) points.push({ x: (i / channels) % width, y: Math.floor(i / channels / width), d });
    }
    return { width, height, points, share: points.length / (width * height) };
  };
  type Box = { left: number; top: number; width: number; height: number };
  /** Ảnh trắng có vài khối tối đóng vai chữ và hình. */
  const withContent = (boxes: Box[]) =>
    sharp({ create: { width: 1200, height: 600, channels: 3, background: "#fff" } })
      .composite(boxes.map((box) => ({ input: { create: { width: box.width, height: box.height, channels: 3 as const, background: "#222" } }, left: box.left, top: box.top })))
      .webp({ lossless: true })
      .toBuffer();

  before(async () => {
    db = await createThrowawayDb();
    m = await load();
    original = await sharp({ create: { width: 1200, height: 600, channels: 3, background: "#fff" } }).webp({ lossless: true }).toBuffer();
    fs.mkdirSync(path.join(STORAGE, "exams/w1/images"), { recursive: true });
    fs.writeFileSync(path.join(STORAGE, PICTURE), original);
    const exam = await m.prisma.exam.create({ data: { threadId: "w1", title: "TST101 w1", sourceUrl: "", totalQuestions: 1, questions: { create: [{ number: 1, name: "Q1", imagePath: PICTURE, sourceImage: "" }] } } });
    examId = exam.id;
    for (const guestId of [ONE, TWO]) await m.prisma.userExam.create({ data: { guestId, examId } });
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
    const d = await changes(a.body, original);
    assert.deepEqual([d.width, d.height], [1200, 600]);
    assert.ok(d.share > 0.003 && d.share < 0.04, `share ${d.share}`); // đủ thấy, không dày
    assert.ok(Math.max(...d.points.map((p) => p.d)) <= 40); // mờ: không che chữ
    assert.ok(fs.readFileSync(path.join(STORAGE, PICTURE)).equals(original));
  });

  it("spreads the mark evenly over the whole picture, text, figures and empty areas alike", async () => {
    const source = await withContent([{ left: 60, top: 90, width: 360, height: 50 }, { left: 780, top: 120, width: 300, height: 220 }]);
    fs.writeFileSync(path.join(STORAGE, PICTURE), source);
    const d = await changes((await get(PICTURE, ONE)).body, source);
    fs.writeFileSync(path.join(STORAGE, PICTURE), original);
    const empty: string[] = [];
    for (let top = 0; top < d.height; top += 300)
      for (let left = 0; left < d.width; left += 400)
        if (d.points.filter((p) => p.x >= left && p.x < left + 400 && p.y >= top && p.y < top + 300).length < 100) empty.push(`${left},${top}`);
    assert.deepEqual(empty, []);
    assert.ok(d.share < 0.04, `share ${d.share}`);
  });

  it("never cuts a mark where the pattern repeats: a cut letter could read as another and trace the wrong person", async () => {
    const source = await sharp({ create: { width: 640, height: 400, channels: 3, background: "#fff" } }).webp({ lossless: true }).toBuffer(); // đúng một ô lặp
    for (const code of ["FP-BBBBBBBB", "FP-DDDDDDDD", "FP-00000000"]) {
      const d = await changes(await m.stamp(source, code), source);
      assert.ok(d.points.length > 500);
      assert.deepEqual(d.points.filter((p) => p.x < 3 || p.y < 3 || p.x > 636 || p.y > 396), [], code);
    }
  });

  it("makes a viewer's picture once and serves the same bytes again", async () => {
    const [a, again] = [await get(PICTURE, ONE), await get(PICTURE, ONE)];
    assert.ok(a.body.equals(again.body));
  });

  it("draws a new picture when the stored file changes", async () => {
    const before_ = await get(PICTURE, ONE);
    fs.writeFileSync(path.join(STORAGE, PICTURE), await sharp({ create: { width: 800, height: 400, channels: 3, background: "#fff" } }).webp().toBuffer());
    const after_ = await get(PICTURE, ONE);
    assert.deepEqual([(await pixels(after_.body)).info.width, before_.body.equals(after_.body)], [800, false]);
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
