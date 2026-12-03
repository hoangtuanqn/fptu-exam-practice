// Mọi tệp tải lên / sinh ra đi qua đây (decision 0021). Khoá = đường dẫn tương đối lưu trong DB (dùng "/"), giống nhau ở đĩa và R2.
import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { CopyObjectCommand, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { Response } from "express";
import { AppError } from "../rules/error";
import { resolveInside } from "./exam-zip";
import { vnDate } from "./time";

export type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };
export type SendOptions = { notFound: string; dotfiles?: "deny" | "allow"; cacheControl?: string };

export interface Storage {
  remote: boolean;
  read(key: string): Promise<Buffer>; // thiếu tệp hoặc khoá không hợp lệ: lỗi code ENOENT
  stat(key: string): Promise<{ mtimeMs: number; size: number }>;
  write(key: string, data: Uint8Array, opts?: { exclusive?: boolean }): Promise<void>; // exclusive: đã có thì lỗi EEXIST
  copy(from: string, to: string): Promise<void>; // không bao giờ ghi đè: đích đã có thì lỗi EEXIST
  remove(key: string): Promise<void>; // tệp không có hoặc khoá không hợp lệ: bỏ qua. R2: chuyển vào trash/
  removePrefix(key: string): Promise<void>; // xoá cả "thư mục" key/. R2: chuyển vào trash/
  send(res: Response, key: string, opts: SendOptions): Promise<void>; // trả tệp ra HTTP (Range, 304, HEAD); thiếu tệp: 404
  localPath(key: string): string; // đường dẫn thật cho script cần tệp trên đĩa; ở chế độ R2 thì ném lỗi
}

const fail = (code: string, key: string) => Object.assign(new Error(`${code}: ${key}`), { code });

/** Khoá chuẩn hoá của một đường dẫn nằm trong root (cùng luật resolveInside); null nếu thoát ra ngoài hoặc chính là root. */
export function storageKey(root: string, rel: string): string | null {
  const abs = rel.includes("\0") ? null : resolveInside(root, rel);
  return abs && path.relative(root, abs).split(path.sep).join("/");
}

export function createLocalStorage(root: string): Storage {
  const find = (key: string) => resolveInside(root, key);
  const must = (key: string) => {
    const abs = find(key);
    if (!abs) throw fail("ENOENT", key);
    return abs;
  };
  const parentOf = async (key: string) => {
    const abs = must(key);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    return abs;
  };
  return {
    remote: false,
    read: async (key) => fs.readFile(must(key)),
    stat: async (key) => fs.stat(must(key)),
    write: async (key, data, opts) => fs.writeFile(await parentOf(key), data, { flag: opts?.exclusive ? "wx" : "w" }),
    copy: async (from, to) => fs.copyFile(must(from), await parentOf(to), constants.COPYFILE_EXCL),
    async remove(key) {
      const abs = find(key);
      if (abs) await fs.rm(abs, { force: true });
    },
    async removePrefix(key) {
      const abs = find(key);
      if (abs) await fs.rm(abs, { recursive: true, force: true });
    },
    send(res, key, { notFound, dotfiles = "deny", cacheControl }) {
      const abs = find(key);
      if (!abs) return Promise.reject(AppError.notFound(notFound));
      if (cacheControl) res.set("Cache-Control", cacheControl);
      return new Promise((resolve, reject) => res.sendFile(abs, { dotfiles }, (err) => (err && !res.headersSent ? reject(AppError.notFound(notFound)) : resolve())));
    },
    localPath: must,
  };
}

const R2_CONNECT_TIMEOUT_MS = 5_000;
const R2_REQUEST_TIMEOUT_MS = 60_000;
const R2_PAGE_SIZE = 1000; // trần của DeleteObjects / ListObjectsV2
const R2_COPY_CONCURRENCY = 10;
// Tệp đã "xoá" trên R2: trash/<ngày>/<khoá cũ>, lifecycle rule của bucket tự dọn. App không bao giờ đọc hay phát thư mục này
const TRASH_DIR = "trash";

export const createR2Client = ({ accountId, accessKeyId, secretAccessKey }: R2Config) =>
  new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    requestHandler: { connectionTimeout: R2_CONNECT_TIMEOUT_MS, requestTimeout: R2_REQUEST_TIMEOUT_MS, throwOnRequestTimeout: true },
    // R2 không hỗ trợ mọi checksum mặc định của SDK
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

export function createR2Storage({ root, bucket, client }: { root: string; bucket: string; client: Pick<S3Client, "send"> }): Storage {
  const send = client.send.bind(client) as (command: unknown) => Promise<any>;
  // Khoá dùng được: nằm trong root và ngoài trash/
  const keyOf = (rel: string) => {
    const k = storageKey(root, rel);
    return k && k.split("/")[0]!.toLowerCase() !== TRASH_DIR ? k : null;
  };
  const must = (rel: string) => {
    const k = keyOf(rel);
    if (!k) throw fail("ENOENT", rel);
    return k;
  };
  // Lỗi của S3 đổi sang mã như đĩa để nơi gọi xử lý giống nhau
  const call = (command: unknown, key: string) =>
    send(command).catch((err: { name?: string; $metadata?: { httpStatusCode?: number } }) => {
      const status = err.$metadata?.httpStatusCode;
      if (status === 404 && err.name !== "NoSuchBucket") throw fail("ENOENT", key);
      if (status === 412) throw fail("EEXIST", key);
      throw err;
    });
  const head = async (rel: string) => {
    const Key = must(rel);
    return call(new HeadObjectCommand({ Bucket: bucket, Key }), Key);
  };
  const get = async (rel: string, Range?: string) => {
    const Key = must(rel);
    return (await call(new GetObjectCommand({ Bucket: bucket, Key, Range }), Key)).Body;
  };

  // Chép từng tệp vào trash/ rồi mới xoá bản gốc; chép lỗi thì ném, không xoá gì của lô đó
  async function trash(keys: string[]) {
    const day = vnDate().toISOString().slice(0, 10);
    for (let i = 0; i < keys.length; i += R2_COPY_CONCURRENCY) {
      const copied = await Promise.all(
        keys.slice(i, i + R2_COPY_CONCURRENCY).map((key) =>
          call(new CopyObjectCommand({ Bucket: bucket, Key: `${TRASH_DIR}/${day}/${key}`, CopySource: `${bucket}/${key.split("/").map(encodeURIComponent).join("/")}` }), key).then(
            () => key,
            (err: NodeJS.ErrnoException) => {
              if (err.code === "ENOENT") return null; // không có gì để xoá
              throw err;
            },
          ),
        ),
      );
      const Objects = copied.flatMap((Key) => (Key ? [{ Key }] : []));
      if (!Objects.length) continue;
      const result = await send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects, Quiet: true } }));
      const first = result.Errors?.[0];
      if (first) throw new Error(`R2 không xoá được ${first.Key}: ${first.Message}`);
    }
  }

  const storage: Storage = {
    remote: true,
    read: async (key) => Buffer.from(await (await get(key)).transformToByteArray()),
    async stat(key) {
      const h = await head(key);
      return { mtimeMs: h.LastModified?.getTime() ?? 0, size: h.ContentLength ?? 0 };
    },
    async write(key, data, opts) {
      const Key = must(key);
      await call(new PutObjectCommand({ Bucket: bucket, Key, Body: data, ...(opts?.exclusive && { IfNoneMatch: "*" }) }), Key);
    },
    // CopyObject không có "chỉ khi chưa có", nên đọc rồi ghi có điều kiện
    copy: async (from, to) => storage.write(to, await storage.read(from), { exclusive: true }),
    async remove(key) {
      const k = keyOf(key);
      if (k) await trash([k]);
    },
    async removePrefix(key) {
      const dir = keyOf(key);
      if (!dir) return;
      let ContinuationToken: string | undefined;
      do {
        const page = await send(new ListObjectsV2Command({ Bucket: bucket, Prefix: `${dir}/`, MaxKeys: R2_PAGE_SIZE, ContinuationToken }));
        await trash((page.Contents ?? []).map((o: { Key: string }) => o.Key));
        ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (ContinuationToken);
    },
    // Làm như res.sendFile: kiểu theo đuôi, ETag/Last-Modified, 304, một khoảng Range (nhiều khoảng thì trả cả tệp), HEAD
    async send(res, key, { notFound, dotfiles = "deny", cacheControl }) {
      const missing = (err: NodeJS.ErrnoException): never => {
        throw err.code === "ENOENT" ? AppError.notFound(notFound) : err;
      };
      const k = keyOf(key);
      if (!k || key.endsWith("/") || (dotfiles === "deny" && k.split("/").some((s) => s.startsWith(".")))) throw AppError.notFound(notFound);
      const h = await head(k).catch(missing);
      const size: number = h.ContentLength ?? 0;
      const req = res.req;
      if (cacheControl) res.set("Cache-Control", cacheControl);
      else if (!res.getHeader("Cache-Control")) res.set("Cache-Control", "public, max-age=0");
      if (!res.getHeader("Content-Type")) res.type(path.posix.extname(k) || "application/octet-stream");
      res.set("Accept-Ranges", "bytes");
      if (h.ETag) res.set("ETag", h.ETag);
      if (h.LastModified) res.set("Last-Modified", h.LastModified.toUTCString());
      if (req.fresh) return void res.status(304).end();

      const ifRange = req.headers["if-range"];
      const ranges = ifRange && ifRange !== h.ETag && ifRange !== h.LastModified?.toUTCString() ? undefined : req.range(size);
      if (ranges === -1) return void res.status(416).set("Content-Range", `bytes */${size}`).end();
      const part = Array.isArray(ranges) && ranges.type === "bytes" && ranges.length === 1 ? ranges[0] : undefined;
      const body = req.method === "HEAD" ? null : ((await get(k, part && `bytes=${part.start}-${part.end}`).catch(missing)) as Readable);
      if (part) res.status(206).set("Content-Range", `bytes ${part.start}-${part.end}/${size}`);
      res.set("Content-Length", String(part ? part.end - part.start + 1 : size));
      if (!body) return void res.end();
      // Người xem ngắt giữa chừng: header đã gửi, pipeline đóng cả hai đầu, không còn gì để báo
      await pipeline(body, res).catch((err: Error) => {
        if (!res.headersSent) throw err;
      });
    },
    localPath(key) {
      throw new Error(`Tệp "${key}" nằm trên R2: lệnh này cần tệp trên đĩa, chỉ chạy được khi không cấu hình R2`);
    },
  };
  return storage;
}
