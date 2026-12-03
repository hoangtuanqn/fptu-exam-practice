import assert from "node:assert/strict";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { after, describe, it } from "node:test";
import express from "express";
import { createLocalStorage, createR2Storage, storageKey, type Storage } from "../src/utils/storage";

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "fepass-storage-"));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const code = (c: string) => (e: NodeJS.ErrnoException) => e.code === c;

// R2 giả trong bộ nhớ: đủ các lệnh module dùng, không gọi mạng
function fakeR2(files: Record<string, string> = {}) {
  const objects = new Map(Object.entries(files).map(([k, v]) => [k, Buffer.from(v)]));
  const failCopy = new Set<string>();
  const log: string[] = [];
  const s3Error = (name: string, httpStatusCode: number) => Object.assign(new Error(name), { name, $metadata: { httpStatusCode } });
  const client = {
    async send(command: any): Promise<any> {
      const op: string = command.constructor.name.replace("Command", "");
      const input = command.input;
      log.push(`${op} ${input.Key ?? input.Prefix ?? input.Delete.Objects.map((o: any) => o.Key).join(",")}`);
      const found = () => {
        const body = objects.get(input.Key);
        if (!body) throw s3Error("NoSuchKey", 404);
        return body;
      };
      if (op === "HeadObject") return { ContentLength: found().length, ETag: '"v1"', LastModified: new Date(0) };
      if (op === "GetObject") {
        const [, a, b] = /bytes=(\d+)-(\d+)/.exec(input.Range ?? "") ?? [];
        const body = a ? found().subarray(Number(a), Number(b) + 1) : found();
        return { Body: Object.assign(Readable.from([body]), { transformToByteArray: async () => body }) };
      }
      if (op === "PutObject") {
        if (input.IfNoneMatch && objects.has(input.Key)) throw s3Error("PreconditionFailed", 412);
        objects.set(input.Key, Buffer.from(input.Body));
      }
      if (op === "CopyObject") {
        const from = decodeURIComponent(input.CopySource).slice("b/".length);
        if (failCopy.has(from)) throw s3Error("InternalError", 500);
        const body = objects.get(from);
        if (!body) throw s3Error("NoSuchKey", 404);
        objects.set(input.Key, body);
      }
      if (op === "ListObjectsV2") return { Contents: [...objects.keys()].filter((k) => k.startsWith(input.Prefix)).map((Key) => ({ Key })) };
      if (op === "DeleteObjects") for (const { Key } of input.Delete.Objects) objects.delete(Key);
      return {};
    },
  };
  return { objects, failCopy, log, storage: createR2Storage({ root: ROOT, bucket: "b", client: client as never }) };
}

describe("storageKey", () => {
  it("maps stored paths to the same key", () => {
    assert.equal(storageKey(ROOT, "exams/t1/images/Q1.webp"), "exams/t1/images/Q1.webp");
    assert.equal(storageKey(ROOT, "exams/t1/../t2/./a.webp"), "exams/t2/a.webp");
    assert.equal(storageKey(ROOT, path.join(ROOT, "bank", "x.webp")), "bank/x.webp");
  });
  it("rejects anything outside the root, and the root itself", () => {
    for (const rel of ["", ".", "..", "../x", "exams/../../x", "exams/..", "a\0b", path.resolve(ROOT, "..", "x")]) assert.equal(storageKey(ROOT, rel), null, rel);
  });
});

describe("local storage", () => {
  const storage = createLocalStorage(ROOT);
  it("writes, reads, copies without overwriting and removes", async () => {
    await storage.write("a/b/one.txt", Buffer.from("1"), { exclusive: true });
    await assert.rejects(storage.write("a/b/one.txt", Buffer.from("2"), { exclusive: true }), code("EEXIST"));
    await storage.copy("a/b/one.txt", "c/two.txt");
    await assert.rejects(storage.copy("a/b/one.txt", "c/two.txt"), code("EEXIST"));
    assert.equal(String(await storage.read("c/two.txt")), "1");
    await storage.remove("c/two.txt");
    await storage.remove("c/two.txt");
    await storage.removePrefix("a");
    await assert.rejects(storage.read("a/b/one.txt"), code("ENOENT"));
    assert.equal(fs.existsSync(path.join(ROOT, "trash")), false);
  });
  it("refuses traversal", async () => {
    await assert.rejects(storage.read("../secret"), code("ENOENT"));
    await assert.rejects(storage.write("../secret", Buffer.from("x")), code("ENOENT"));
    await storage.removePrefix("..");
    assert.ok(fs.existsSync(ROOT));
  });
});

describe("R2 storage (fake client)", () => {
  const day = /^trash\/\d{4}-\d{2}-\d{2}\//;

  it("moves removed objects to trash and leaves neighbours alone", async () => {
    const r2 = fakeR2({ "exams/t1/a b.webp": "a", "exams/t1/files/b.pdf": "b", "exams/t10/c.webp": "c", "avatars/d.webp": "d" });
    await r2.storage.removePrefix("exams/t1");
    await r2.storage.remove("avatars/d.webp");
    await r2.storage.remove("avatars/missing.webp");
    const keys = [...r2.objects.keys()].sort();
    assert.deepEqual(keys.filter((k) => !day.test(k)), ["exams/t10/c.webp"]);
    assert.deepEqual(keys.filter((k) => day.test(k)).map((k) => k.replace(day, "")).sort(), ["avatars/d.webp", "exams/t1/a b.webp", "exams/t1/files/b.pdf"]);
  });

  it("keeps the original when the copy to trash fails", async () => {
    const r2 = fakeR2({ "avatars/d.webp": "d" });
    r2.failCopy.add("avatars/d.webp");
    await assert.rejects(r2.storage.remove("avatars/d.webp"));
    assert.ok(r2.objects.has("avatars/d.webp"));
    assert.ok(!r2.log.some((l) => l.startsWith("DeleteObjects")));
  });

  it("never reads, writes or deletes under trash/ or outside the root", async () => {
    const r2 = fakeR2({ "trash/2026-01-01/avatars/d.webp": "d" });
    for (const key of ["trash/2026-01-01/avatars/d.webp", "avatars/../trash/2026-01-01/avatars/d.webp", "TRASH/x", "../x"]) {
      await assert.rejects(r2.storage.read(key), code("ENOENT"));
      await assert.rejects(r2.storage.stat(key), code("ENOENT"));
      await assert.rejects(r2.storage.write(key, Buffer.from("x")), code("ENOENT"));
      await r2.storage.remove(key);
      await r2.storage.removePrefix(key);
    }
    await r2.storage.removePrefix("trash");
    assert.deepEqual(r2.log, []);
  });

  it("does not overwrite on exclusive write or copy", async () => {
    const r2 = fakeR2({ "bank/A/x.webp": "x", "exams/t/y.webp": "y" });
    await assert.rejects(r2.storage.copy("exams/t/y.webp", "bank/A/x.webp"), code("EEXIST"));
    assert.equal(String(await r2.storage.read("bank/A/x.webp")), "x");
    assert.throws(() => r2.storage.localPath("bank/A/x.webp"), /R2/);
  });

  it("serves like sendFile: type, range, 304, 404", async () => {
    const storage: Storage = fakeR2({ "v/a.mp4": "0123456789", "trash/a.mp4": "t" }).storage;
    const app = express();
    app.use((req, res) => {
      storage.send(res, decodeURIComponent(req.path.slice(1)), { notFound: "x" }).catch((e) => res.status(e.statusCode ?? e.status ?? 500).end());
    });
    const server = app.listen(0);
    const get = (url: string, headers: Record<string, string> = {}) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/${url}`, { headers });
    try {
      const full = await get("v/a.mp4");
      assert.deepEqual([full.status, full.headers.get("content-type"), full.headers.get("accept-ranges"), await full.text()], [200, "video/mp4", "bytes", "0123456789"]);
      const part = await get("v/a.mp4", { Range: "bytes=2-4" });
      assert.deepEqual([part.status, part.headers.get("content-range"), await part.text()], [206, "bytes 2-4/10", "234"]);
      assert.equal((await get("v/a.mp4", { Range: "bytes=50-" })).status, 416);
      // fetch tự thêm Cache-Control: no-cache khi gửi If-None-Match trừ khi mình đặt sẵn
      assert.equal((await get("v/a.mp4", { "If-None-Match": '"v1"', "Cache-Control": "max-age=0" })).status, 304);
      assert.equal((await get("v/none.mp4")).status, 404);
      assert.equal((await get("trash%2Fa.mp4")).status, 404);
    } finally {
      server.close();
    }
  });
});
