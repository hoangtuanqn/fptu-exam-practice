import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express from "express";
import { isInternalCall } from "../src/utils/internal-call";

describe("isInternalCall", () => {
  it("is true only in production, from loopback, without a forwarded header", () => {
    for (const ip of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) {
      assert.equal(isInternalCall(ip, undefined, true), true, ip);
      assert.equal(isInternalCall(ip, undefined, false), false, ip);
      assert.equal(isInternalCall(ip, "203.0.113.7", true), false, ip);
      assert.equal(isInternalCall(ip, "127.0.0.1", true), false, ip);
      assert.equal(isInternalCall(ip, "", true), false, ip);
    }
    for (const ip of ["203.0.113.7", "::ffff:203.0.113.7", "", undefined]) assert.equal(isInternalCall(ip, undefined, true), false, String(ip));
  });
});

describe("makeLimiter with internal calls", () => {
  let server: ReturnType<express.Express["listen"]>;
  let base = "";

  before(async () => {
    // isProd được đọc lúc nạp module nên phải đặt biến trước khi import
    process.env.NODE_ENV = "production";
    process.env.DATABASE_URL ||= "mysql://test@localhost/test";
    process.env.JWT_SECRET ||= "x".repeat(32);
    const { makeLimiter } = await import("../src/middlewares/rateLimit.middlewares");
    const app = express();
    app.set("trust proxy", 1);
    const ok: express.RequestHandler = (_req, res) => void res.json({});
    app.all("/read", makeLimiter({ limit: 1 }), ok);
    app.all("/write", makeLimiter({ limit: 1 }), ok);
    app.get("/own-skip", makeLimiter({ limit: 1, skip: (req) => req.query.vip === "1" }), ok);
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => new Promise<void>((r) => server.close(() => r())));

  const status = async (path: string, method = "GET", forwarded?: string) =>
    (await fetch(base + path, { method, headers: forwarded === undefined ? {} : { "x-forwarded-for": forwarded } })).status;

  it("never limits internal GET and HEAD reads", async () => {
    for (const method of ["GET", "GET", "HEAD"]) assert.equal(await status("/read", method), 200);
  });

  it("still limits proxied reads, even when the client claims to be loopback", async () => {
    assert.equal(await status("/read", "GET", "127.0.0.1"), 200);
    assert.equal(await status("/read", "GET", "127.0.0.1"), 429);
  });

  it("still limits internal writes", async () => {
    assert.equal(await status("/write", "POST"), 200);
    assert.equal(await status("/write", "POST"), 429);
  });

  it("keeps the skip passed by the route", async () => {
    assert.equal(await status("/own-skip?vip=1", "GET", "203.0.113.7"), 200);
    assert.equal(await status("/own-skip?vip=1", "GET", "203.0.113.7"), 200);
    assert.equal(await status("/own-skip", "GET", "203.0.113.7"), 200);
    assert.equal(await status("/own-skip", "GET", "203.0.113.7"), 429);
  });
});
