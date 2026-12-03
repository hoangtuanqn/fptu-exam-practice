/**
 * Save the figure of every question picture as its own file, so it can be reused.
 *
 *   npm run extract:figures -- [--dry-run] [--out=<folder>] [--limit=<n>]
 *
 * Targets: bank questions and exam question texts whose text says "(See picture)". The figure is the content of the right
 * column of the 1920x720 frame (the left column is the text). The file is named by its own hash (figures/<2 chars>/<hash>.webp),
 * so the same figure is stored once. Files are never overwritten or deleted. Safe to run again: rows that have a figure are skipped.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { storage } from "../src/configs/storage";
import { prisma } from "../src/configs/prisma";
import { parseArgs } from "./lib/cli-args";

const FRAME = { width: 1920, height: 720 };
const RIGHT = 940; // the text column ends well before this
const TOP = 40; // below the gold header
const LOGO = { x: 1690, y: 590 }; // FEPass logo, bottom right
const INK = 235; // darker than this is content, not background
const MARGIN = 10;
const MIN_SIDE = 15;

/** The box of the content in the right column, or null when there is none (or the frame has another size). */
async function figureBox(file: Buffer) {
  const { data, info } = await sharp(file).flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== FRAME.width || info.height !== FRAME.height) return null;
  let x0 = info.width, x1 = -1, y0 = info.height, y1 = -1;
  for (let y = TOP; y < info.height; y++) {
    for (let x = RIGHT; x < info.width; x++) {
      if (x >= LOGO.x && y >= LOGO.y) continue;
      if (data[y * info.width + x]! >= INK) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 - x0 < MIN_SIDE || y1 - y0 < MIN_SIDE) return null;
  const left = Math.max(RIGHT, x0 - MARGIN), top = Math.max(TOP, y0 - MARGIN);
  return { left, top, width: Math.min(info.width, x1 + MARGIN + 1) - left, height: Math.min(info.height, y1 + MARGIN + 1) - top };
}

async function main() {
  const args = parseArgs();
  const dry = args.has("dry-run");
  const out = args.get("out"); // không có: ghi vào storage
  const limit = args.number("limit") ?? Infinity;
  const [banks, texts] = await Promise.all([
    prisma.bankQuestion.findMany({ where: { stem: { contains: "see picture" }, figurePath: null }, select: { id: true, imagePath: true } }),
    prisma.examQuestionText.findMany({ where: { hasFigure: true, figurePath: null }, select: { examQuestionId: true, question: { select: { imagePath: true } } } }),
  ]);
  const jobs = [
    ...banks.map((b) => ({ picture: b.imagePath, save: (figure: string) => prisma.bankQuestion.update({ where: { id: b.id }, data: { figurePath: figure } }) })),
    ...texts.map((t) => ({ picture: t.question.imagePath, save: (figure: string) => prisma.examQuestionText.update({ where: { examQuestionId: t.examQuestionId }, data: { figurePath: figure } }) })),
  ].slice(0, limit);

  let saved = 0, noFigure = 0, newFiles = 0;
  const empty: string[] = [];
  for (const job of jobs) {
    const picture = await storage.read(job.picture);
    const box = await figureBox(picture);
    if (!box) { noFigure++; empty.push(job.picture); continue; }
    const bytes = await sharp(picture).extract(box).webp({ lossless: true }).toBuffer();
    const hash = crypto.createHash("sha1").update(bytes).digest("hex");
    const rel = `figures/${hash.slice(0, 2)}/${hash}.webp`;
    if (dry) { saved++; continue; }
    try {
      if (out) {
        await fs.mkdir(path.dirname(path.join(out, rel)), { recursive: true });
        await fs.writeFile(path.join(out, rel), bytes, { flag: "wx" });
      } else await storage.write(rel, bytes, { exclusive: true });
      newFiles++;
    } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
    await job.save(rel);
    saved++;
  }
  console.log(`${dry ? "dry run: would save" : "saved"} ${saved} figures (${newFiles} new files, the rest shared) | no figure found in ${noFigure} pictures`);
  if (empty.length) console.log("no figure:", empty.slice(0, 10).join(", "), empty.length > 10 ? "..." : "");
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e.message); process.exit(1); });
