// Chuyển đề sang kho: câu đã nối dùng ảnh, đáp án, chủ đề của kho; lịch sử viết theo chữ cái của ảnh cũ được đổi sang ảnh kho.
// Mỗi đề một transaction và đánh dấu applied_at nên chạy lại được. Ảnh cũ không xoá. Chạy khi máy chủ đang dừng.
import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { storageDir } from "../configs/env";
import { prisma } from "../configs/prisma";
import { isBankExam } from "../constants/question-bank";
import { questionBankCutoverRepository as repo } from "../repositories/question-bank-cutover.repository";
import { questionBankRepository } from "../repositories/question-bank.repository";
import type { Db } from "../repositories/wallet.repository";
import { bankImagePath, remapAnswersJson, remapAnswerText, remapAttemptDetails, remapCommentBody, reorders } from "../utils/bank-history";
import { resolveInside } from "../utils/exam-zip";
import { translateAnswer, type LetterMap } from "../utils/question-bank";
import { gradeAttempt, type GradedQuestion } from "./grading.service";
import { fileMd5, questionBankService } from "./question-bank.service";

const TX_TIMEOUT_MS = 120_000;
const index = (l: string) => l.charCodeAt(0) - 65;

/** Một lượt làm trước khi đổi chữ: số câu đúng / sai tính từ chữ, và nội dung phương án đã chọn của các câu đổi thứ tự. */
export interface AttemptRecord {
  id: string;
  correct: number;
  wrong: number;
  chosen: Record<string, string[]>;
}

const emptyCounts = () => ({ rows: 0, explanationsDeleted: 0, history: { attempts: 0, sessions: 0, votes: 0, comments: 0, reports: 0 } });

export interface CutoverReport extends ReturnType<typeof emptyCounts> {
  dryRun: boolean;
  pictures: number; // ảnh kho được chép
  exams: number;
  skipped: { bankQuestionId: number; why: "picture" }[]; // không còn ảnh đúng thứ tự phương án: câu giữ ảnh cũ
}

type Options = { dryRun: boolean; record?: (entries: AttemptRecord[]) => Promise<void> };
type Bank = Awaited<ReturnType<typeof repo.banks>>[number];

// Map.groupBy của Node chưa có trong "lib" ES2022 của dự án
function groupBy<K, V>(items: V[], keyOf: (item: V) => K) {
  const groups = new Map<K, V[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

const tally = (details: GradedQuestion[]) => {
  const g = gradeAttempt(details.map((d) => ({ number: d.number, answer: d.correct.join(" ") })), Object.fromEntries(details.map((d) => [String(d.number), d.chosen])));
  return { correct: g.correct, wrong: g.wrong };
};
const textsOf = (letters: string[], options: string[]) => letters.map((l) => options[index(l)] ?? l).sort();

async function copyPicture(from: string, to: string) {
  const target = resolveInside(storageDir, to)!;
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(resolveInside(storageDir, from)!, target, constants.COPYFILE_EXCL).catch(async (err: NodeJS.ErrnoException) => {
    if (err.code !== "EEXIST" || (await fileMd5(to)) !== (await fileMd5(from))) throw err; // đã chép ở lượt trước
  });
}

/** Đổi lịch sử của các câu đổi thứ tự. Trả về số bản ghi thay đổi; `record` nhận trạng thái trước khi đổi. */
async function rewriteHistory(db: Db, examId: string, maps: Map<number, LetterMap>, options: Map<number, string[]>, { dryRun, record }: Options) {
  const numbers = [...maps.keys()];
  const [attempts, sessions, votes, comments, reports] = maps.size
    ? await Promise.all([repo.attempts(db, examId), repo.sessions(db, examId), repo.votes(db, examId, numbers), repo.autoVoteComments(db, examId, numbers), repo.pendingReports(db, examId, numbers)])
    : [[], [], [], [], []];

  const entries = attempts.map((a): AttemptRecord => {
    const details = a.details as unknown as GradedQuestion[];
    const chosen = details.flatMap((d) => {
      const map = maps.get(d.number);
      return map ? [[String(d.number), textsOf(d.chosen.map((l) => map[l] ?? l), options.get(d.number)!)] as const] : [];
    });
    return { id: a.id, ...tally(details), chosen: Object.fromEntries(chosen) };
  });
  if (!dryRun) await record?.(entries); // ghi trước khi đổi: đứt giữa chừng thì transaction huỷ và lượt sau ghi lại

  const counts = emptyCounts().history;
  const changed = (before: unknown, next: unknown) => JSON.stringify(before) !== JSON.stringify(next);
  for (const a of attempts) {
    const next = remapAttemptDetails(a.details as unknown as GradedQuestion[], maps);
    if (!changed(a.details, next)) continue;
    counts.attempts++;
    if (!dryRun) await repo.setAttempt(db, a.id, next as unknown as object[]);
  }
  for (const s of sessions) {
    const next = remapAnswersJson(s.answers as Record<string, string[]>, maps);
    if (!changed(s.answers, next)) continue;
    counts.sessions++;
    if (!dryRun) await repo.setSession(db, s.id, next, s.updatedAt);
  }
  for (const v of votes) {
    const next = remapAnswerText(v.answers, maps.get(v.questionNumber)!);
    if (next === v.answers) continue;
    counts.votes++;
    if (!dryRun) await repo.setVote(db, v, next);
  }
  for (const c of comments) {
    const next = remapCommentBody(c.body, maps.get(c.questionNumber)!);
    if (next === c.body) continue;
    counts.comments++;
    if (!dryRun) await repo.setComment(db, c.id, next);
  }
  for (const r of reports) {
    const map = maps.get(r.questionNumber)!;
    const next = { currentAnswer: remapAnswerText(r.currentAnswer, map), proposedAnswer: remapAnswerText(r.proposedAnswer, map) };
    if (next.currentAnswer === r.currentAnswer && next.proposedAnswer === r.proposedAnswer) continue;
    counts.reports++;
    if (!dryRun) await repo.setReport(db, r.id, next);
  }
  return counts;
}

/** Chuyển các dòng chờ chuyển của một đề. `pictures` = câu kho -> ảnh trong bank/. */
async function applyExam(db: Db, examId: string, ids: number[], pictures: Map<number, string>, opts: Options) {
  const logs = new Map((await questionBankRepository.logs(db, ids)).filter((l) => !l.appliedAt).map((l) => [l.examQuestionId, l]));
  const rows = (await repo.rows(db, [...logs.keys()])).filter((r) => r.bankQuestionId === logs.get(r.id)!.bankQuestionId);
  if (!rows.length) return null;
  const banks = new Map<number, Bank>((await repo.banks(db, rows.map((r) => r.bankQuestionId!))).map((b) => [b.id, b]));

  const maps = new Map<number, LetterMap>();
  const options = new Map<number, string[]>();
  const next = rows.map((row) => {
    const bank = banks.get(row.bankQuestionId!)!;
    const map = JSON.parse(logs.get(row.id)!.letterMap) as LetterMap;
    if (reorders(map)) {
      maps.set(row.number, map);
      options.set(row.number, bank.options as string[]);
    }
    // Câu chờ duyệt hoặc chưa có đáp án chung: đề giữ đáp án của mình, viết theo chữ trên ảnh kho
    const answer = bank.status === "OK" && bank.answer ? bank.answer : reorders(map) ? translateAnswer(row.answer, map) : row.answer;
    return { row, bank, answer, explanationStale: reorders(map) || answer !== row.answer };
  });

  const history = await rewriteHistory(db, examId, maps, options, opts);
  const stale = next.filter((n) => n.explanationStale).map((n) => n.row);
  if (opts.dryRun) return { rows: rows.length, explanationsDeleted: await repo.countExplanations(db, stale), history };

  const explanationsDeleted = await questionBankRepository.deleteExplanations(db, stale);
  for (const { row, bank, answer } of next) {
    await repo.updateRow(db, row.id, { imagePath: pictures.get(bank.id)!, answer, topic: bank.topic ?? row.topic, ...(bank.imageHash && { imageHash: bank.imageHash }) });
  }
  await repo.markApplied(db, rows.map((r) => r.id));
  return { rows: rows.length, explanationsDeleted, history };
}

export interface ReleaseReport extends ReturnType<typeof emptyCounts> {
  dryRun: boolean;
  exams: number;
  removedBankQuestions: number;
  skipped: { examQuestionId: number; why: "picture" }[]; // ảnh cũ không còn đúng: dòng giữ liên kết
}

const invert = (map: LetterMap): LetterMap => Object.fromEntries(Object.entries(map).map(([from, to]) => [to, from]));

/** Trả các dòng của một đề về ảnh, đáp án và chữ cái trong lịch sử của chính đề đó rồi gỡ khỏi kho. */
async function releaseExam(db: Db, examId: string, ids: number[], dryRun: boolean) {
  const logs = new Map((await questionBankRepository.logs(db, ids)).map((l) => [l.examQuestionId, l]));
  const rows = await repo.rows(db, ids);
  const banks = new Map((await repo.banks(db, [...new Set(rows.flatMap((r) => r.bankQuestionId ?? []))])).map((b) => [b.id, b]));
  const maps = new Map<number, LetterMap>();
  const options = new Map<number, string[]>();
  const skipped: ReleaseReport["skipped"] = [];
  const released: { row: (typeof rows)[number]; restore: { imagePath: string; answer: string } | null; stale: boolean }[] = [];
  for (const row of rows) {
    const log = logs.get(row.id);
    if (!log?.appliedAt) {
      released.push({ row, restore: null, stale: false }); // chưa chuyển đổi: dòng vẫn đang dùng ảnh của mình
      continue;
    }
    const picture = await fileMd5(log.oldImagePath);
    if (!picture || (log.imageMd5 && picture !== log.imageMd5)) {
      skipped.push({ examQuestionId: row.id, why: "picture" });
      continue;
    }
    const map = JSON.parse(log.letterMap) as LetterMap;
    const moved = reorders(map);
    if (moved) {
      maps.set(row.number, invert(map));
      options.set(row.number, banks.get(row.bankQuestionId!)!.options as string[]);
    }
    released.push({ row, restore: { imagePath: log.oldImagePath, answer: moved ? translateAnswer(row.answer, invert(map)) : row.answer }, stale: moved });
  }
  const history = await rewriteHistory(db, examId, maps, options, { dryRun });
  const stale = released.filter((r) => r.stale).map((r) => r.row);
  if (dryRun) return { rows: released.length, explanationsDeleted: await repo.countExplanations(db, stale), history, skipped, bankIds: [] as number[] };

  const explanationsDeleted = await questionBankRepository.deleteExplanations(db, stale);
  for (const { row, restore } of released) if (restore) await repo.updateRow(db, row.id, restore);
  await questionBankRepository.unlink(db, released.map((r) => r.row.id));
  return { rows: released.length, explanationsDeleted, history, skipped, bankIds: released.map((r) => r.row.bankQuestionId!) };
}

export const questionBankCutoverService = {
  /** Gỡ khỏi kho mọi đề không còn đạt luật của kho (chạy lại được). Chạy khi máy chủ đang dừng. */
  async release({ dryRun }: { dryRun: boolean }): Promise<ReleaseReport> {
    const outside = (await repo.linkedRows(prisma)).filter((r) => !isBankExam(r.exam));
    const report: ReleaseReport = { dryRun, exams: 0, removedBankQuestions: 0, skipped: [], ...emptyCounts() };
    const bankIds = new Set<number>();
    for (const [examId, rows] of groupBy(outside, (r) => r.examId)) {
      const run = (db: Db) => releaseExam(db, examId, rows.map((r) => r.id), dryRun);
      const done = dryRun ? await run(prisma) : await prisma.$transaction(run, { timeout: TX_TIMEOUT_MS });
      report.exams++;
      report.rows += done.rows;
      report.explanationsDeleted += done.explanationsDeleted;
      report.skipped.push(...done.skipped);
      for (const key of Object.keys(done.history) as (keyof CutoverReport["history"])[]) report.history[key] += done.history[key];
      for (const id of done.bankIds) bankIds.add(id);
    }
    if (bankIds.size) report.removedBankQuestions = (await questionBankRepository.removeUnused(prisma, [...bankIds])).count;
    return report;
  },

  async cutover(opts: Options): Promise<CutoverReport> {
    const { problems } = await questionBankService.verify();
    if (problems.length) throw new Error(`bank verify found ${problems.length} problems, fix them first (${problems[0]})`);

    const logs = new Map((await repo.unappliedLogs(prisma)).map((l) => [l.examQuestionId, l]));
    const pending = (await repo.linkedRows(prisma)).filter((r) => logs.get(r.id)?.bankQuestionId === r.bankQuestionId);
    const report: CutoverReport = { dryRun: opts.dryRun, pictures: 0, exams: 0, skipped: [], ...emptyCounts() };

    // 1. Ảnh kho: chép trước, ngoài transaction. Nguồn phải là bản cùng thứ tự phương án và còn đúng nội dung lúc nối.
    const byBank = groupBy(pending, (r) => r.bankQuestionId!);
    const pictures = new Map<number, string>();
    for (const bank of await repo.banks(prisma, [...byBank.keys()])) {
      if (bank.imagePath.startsWith("bank/") && (await fileMd5(bank.imagePath))) {
        pictures.set(bank.id, bank.imagePath);
        continue;
      }
      const sameOrder = byBank
        .get(bank.id)!
        .filter((r) => !reorders(JSON.parse(logs.get(r.id)!.letterMap) as LetterMap))
        .sort((a, b) => Number(b.imagePath === bank.imagePath) - Number(a.imagePath === bank.imagePath));
      let source: { imagePath: string; md5: string } | undefined;
      for (const row of sameOrder) {
        const md5 = await fileMd5(row.imagePath);
        const linkedAs = logs.get(row.id)!.imageMd5;
        if (md5 && (!linkedAs || linkedAs === md5)) {
          source = { imagePath: row.imagePath, md5 };
          break;
        }
      }
      if (!source) {
        report.skipped.push({ bankQuestionId: bank.id, why: "picture" });
        continue;
      }
      const target = bankImagePath(bank.subjectCode, bank.id, source.md5);
      if (!opts.dryRun) {
        await copyPicture(source.imagePath, target);
        await questionBankRepository.update(prisma, bank.id, { imagePath: target });
      }
      pictures.set(bank.id, target);
      report.pictures++;
    }

    // 2. Từng đề một transaction
    const byExam = groupBy(pending.filter((r) => pictures.has(r.bankQuestionId!)), (r) => r.examId);
    for (const [examId, rows] of byExam) {
      const run = (db: Db) => applyExam(db, examId, rows.map((r) => r.id), pictures, opts);
      const done = opts.dryRun ? await run(prisma) : await prisma.$transaction(run, { timeout: TX_TIMEOUT_MS });
      if (!done) continue;
      report.exams++;
      report.rows += done.rows;
      report.explanationsDeleted += done.explanationsDeleted;
      for (const key of Object.keys(done.history) as (keyof CutoverReport["history"])[]) report.history[key] += done.history[key];
    }
    return report;
  },

  /** Tính lại từ chữ cái mới và phương án của kho; liệt kê chỗ khác với trạng thái ghi trước khi đổi. */
  async cutoverVerify(records: AttemptRecord[]): Promise<string[]> {
    // Một lượt làm có thể được ghi nhiều lần (chạy lại): gộp câu, số đúng / sai lấy lần cuối
    const merged = new Map<string, AttemptRecord>();
    for (const r of records) merged.set(r.id, { ...r, chosen: { ...merged.get(r.id)?.chosen, ...r.chosen } });
    const attempts = new Map((await repo.attemptsByIds(prisma, [...merged.keys()])).map((a) => [a.id, a]));
    const options = new Map((await repo.optionRows(prisma, [...new Set([...attempts.values()].map((a) => a.examId))])).map((q) => [`${q.examId}:${q.number}`, q.bankQuestion!.options as string[]]));

    const problems: string[] = [];
    for (const record of merged.values()) {
      const attempt = attempts.get(record.id);
      if (!attempt) {
        problems.push(`attempt ${record.id}: no longer exists`);
        continue;
      }
      const details = attempt.details as unknown as GradedQuestion[];
      const now = tally(details);
      if (now.correct !== record.correct || now.wrong !== record.wrong) problems.push(`attempt ${record.id}: correct/wrong was ${record.correct}/${record.wrong}, now ${now.correct}/${now.wrong}`);
      for (const [number, texts] of Object.entries(record.chosen)) {
        const chosen = details.find((d) => d.number === Number(number))?.chosen ?? [];
        const found = textsOf(chosen, options.get(`${attempt.examId}:${number}`) ?? []);
        if (JSON.stringify(found) !== JSON.stringify(texts)) problems.push(`attempt ${record.id}: question ${number} chosen options differ`);
      }
    }
    return problems;
  },
};
