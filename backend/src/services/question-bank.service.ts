import { createHash } from "node:crypto";
import { storage } from "../configs/storage";
import { prisma } from "../configs/prisma";
import { isBankExam } from "../constants/question-bank";
import { questionBankRepository as repo } from "../repositories/question-bank.repository";
import type { Db } from "../repositories/wallet.repository";
import type { AiAnswers, BankGroup, GroupsFile } from "../rules/requests/question-bank.request";
import { answerKey, COUNTED, letterMapOf, mapAnswer, resolveBankAnswer, type LetterMap } from "../utils/question-bank";
import { runPool } from "../utils/material-analysis";

/** Một câu trong questions.json: đầu vào của công cụ dò câu trùng. */
export interface ExportRow {
  questionId: number;
  threadId: string;
  subject: string;
  number: number;
  imagePath: string;
  examCreatedAt: string;
  // Chỉ có ở dòng đại diện của một câu đã trong kho (dò câu mới): chữ lưu trong kho, theo thứ tự phương án của ảnh kho
  text?: { stem: string; options: string[]; choose: number };
  oldImagePath?: string; // ảnh của dòng trước khi chuyển sang kho: công cụ dò tìm cờ đã đọc (có hình, code) theo tên này
}

export type SkipReason = "missing-question" | "image-changed" | "wrong-subject" | "regroup" | "bad-order";

export interface ReviewItem {
  key: string;
  subject: string;
  imagePath: string;
  options: string[]; // theo thứ tự của nhóm: đáp án AI trả về dùng đúng chữ cái này
  choose: number;
  candidates: { answer: string; source: string; exams: number }[];
}

export interface ApplyReport {
  created: number; // câu mới trong kho
  linked: number; // câu của đề vừa được nối
  unchanged: number; // nhóm không có gì phải ghi
  detached: number[]; // câu của đề bị gỡ liên kết vì ảnh hoặc môn đã đổi sau khi nối
  skipped: { key: string; why: SkipReason }[];
  needsReview: ReviewItem[];
}

type Member = Awaited<ReturnType<typeof repo.members>>[number];
interface GroupResult {
  skipped?: SkipReason;
  created?: boolean;
  linked?: number;
  unchanged?: boolean;
  review?: ReviewItem;
}

const letter = (i: number) => String.fromCharCode(65 + i);
const index = (l: string) => l.charCodeAt(0) - 65;
const identity = (n: number) => Array.from({ length: n }, (_, i) => i);
const isPermutation = (order: number[], n: number) => order.length === n && new Set(order).size === n && order.every((v) => v >= 0 && v < n);
const TX_TIMEOUT_MS = 30_000;

/** Đáp án của một bản đổi sang chữ cái khác; chữ không có trên ảnh (dữ liệu sai) thì bản đó không được tính. */
const mapped = (answer: string, map: LetterMap) => {
  try {
    return mapAnswer(answer, map);
  } catch {
    return "";
  }
};

/** Mỗi câu kho của các môn một dòng đề đang hiện đúng ảnh kho; câu chưa chuyển đổi không có dòng nào như vậy. */
async function representatives(subjects: string[]): Promise<ExportRow[]> {
  return (await repo.banksWithRows(subjects)).flatMap((bank) => {
    const row = bank.questions.find((q) => q.imagePath === bank.imagePath);
    if (!row) return [];
    const oldImagePath = bank.mergeLog.find((l) => l.examQuestionId === row.id)?.oldImagePath;
    return [{ questionId: row.id, threadId: row.exam.threadId, subject: bank.subjectCode, number: row.number, imagePath: row.imagePath, examCreatedAt: row.exam.createdAt.toISOString(), text: { stem: bank.stem, options: bank.options as string[], choose: bank.chooseCount }, ...(oldImagePath && { oldImagePath }) }];
  });
}

/** Dấu nội dung của ảnh đang lưu; null = không đọc được. */
export async function fileMd5(imagePath: string) {
  return storage.read(imagePath).then(
    (b) => createHash("md5").update(b).digest("hex"),
    (err: NodeJS.ErrnoException) => {
      if (storage.remote && err.code !== "ENOENT") throw err; // R2 lỗi tạm thời không được coi là "ảnh đã đổi"
      return null;
    },
  );
}

// Ảnh nằm trên R2 nên đọc từng ảnh một rất chậm: đọc / chép nhiều ảnh cùng lúc
export const PICTURE_CONCURRENCY = 16;

/** fileMd5 của nhiều ảnh, mỗi ảnh đọc một lần. */
async function fileMd5s(imagePaths: string[]) {
  const found = new Map<string, string | null>();
  await runPool([...new Set(imagePaths)], PICTURE_CONCURRENCY, async (p) => void found.set(p, await fileMd5(p)));
  return found;
}

/** Đáp án viết theo thứ tự phương án `from` đổi sang thứ tự `to`, ghép theo chữ của phương án; không ghép được thì rỗng. */
function remapByText(answer: string, from: string[], to: string[]) {
  if (from.length !== to.length) return "";
  const order = from.map((o) => to.indexOf(o));
  return isPermutation(order, to.length) ? mapped(answer, letterMapOf(order)) : "";
}

/** Câu đã nối nhưng ảnh (đường dẫn hoặc nội dung) hay môn đã đổi: liên kết cũ không còn đúng. */
async function staleLinks() {
  const [linked, logs] = await Promise.all([repo.linkedWithSubjects(), repo.allLogs()]);
  const logOf = new Map(logs.map((l) => [l.examQuestionId, l]));
  const stale: { id: number; why: "picture" | "subject" }[] = [];
  // Chỉ những dòng chưa chuyển đổi và đường dẫn chưa đổi mới cần so nội dung ảnh
  const md5s = await fileMd5s(
    linked.flatMap((q) => {
      const log = logOf.get(q.id);
      return log && !log.appliedAt && log.imageMd5 && log.oldImagePath === q.imagePath ? [q.imagePath] : [];
    }),
  );
  for (const q of linked) {
    const log = logOf.get(q.id);
    if (q.exam.subjectCode?.toUpperCase() !== q.bankQuestion!.subjectCode) stale.push({ id: q.id, why: "subject" });
    else if (log?.appliedAt) {
      // đã chuyển đổi: dòng phải đang dùng đúng ảnh kho
      if (q.imagePath !== q.bankQuestion!.imagePath) stale.push({ id: q.id, why: "picture" });
    } else if (log && (log.oldImagePath !== q.imagePath || (log.imageMd5 && md5s.get(q.imagePath) !== log.imageMd5))) stale.push({ id: q.id, why: "picture" });
  }
  return { linked, logOf, stale };
}

const mostCommon = (values: (string | null)[]) => {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

/** Các đáp án đang có của một nhóm (chữ cái theo nhóm) và số đề ghi mỗi đáp án, để người hoặc AI giải. */
function candidatesOf(group: BankGroup, members: Map<number, Member>) {
  const found = new Map<string, { answer: string; source: string; exams: Set<string> }>();
  for (const m of group.members) {
    const row = members.get(m.questionId)!;
    const source = row.exam.answerSource;
    const answer = source === "MANUAL" || source === "AI" ? mapped(row.answer, letterMapOf(m.order)) : "";
    if (!answer) continue;
    const c = found.get(`${answer}|${source}`) ?? { answer, source, exams: new Set<string>() };
    c.exams.add(row.examId);
    found.set(`${answer}|${source}`, c);
  }
  return [...found.values()].map((c) => ({ ...c, exams: c.exams.size })).sort((a, b) => a.answer.localeCompare(b.answer) || a.source.localeCompare(b.source));
}

/** Ghi một nhóm (hoặc chỉ tính, khi dryRun). `elsewhere` = câu của đề -> khoá nhóm trong cùng tệp, để không cho hai nhóm ghi một câu kho. */
async function applyGroup(db: Db, group: BankGroup, ai: AiAnswers, elsewhere: Map<number, string>, stale: Set<number>, md5s: Map<string, string | null>, dryRun: boolean): Promise<GroupResult> {
  const found = await repo.members(db, group.members.map((m) => m.questionId));
  const members = new Map(found.map((q) => [q.id, stale.has(q.id) ? { ...q, bankQuestionId: null } : q]));
  for (const m of group.members) {
    const row = members.get(m.questionId);
    if (!row) return { skipped: "missing-question" };
    if (row.imagePath !== m.imagePath || md5s.get(m.imagePath) !== m.imageMd5) return { skipped: "image-changed" };
    if (row.exam.subjectCode?.toUpperCase() !== group.subject) return { skipped: "wrong-subject" };
  }
  const n = group.options.length;
  if (!members.has(group.canonical) || group.members.some((m) => !isPermutation(m.order, n))) return { skipped: "bad-order" };

  const linkedIds = [...new Set(group.members.flatMap((m) => members.get(m.questionId)!.bankQuestionId ?? []))];
  if (linkedIds.length > 1) return { skipped: "regroup" };
  const row = linkedIds.length ? await repo.findById(db, linkedIds[0]!) : await repo.findByKey(db, group.subject, group.key);
  const bank = row && { ...row, questions: row.questions.filter((q) => !stale.has(q.id)) };
  if (bank && (bank.subjectCode !== group.subject || bank.questions.some((q) => (elsewhere.get(q.id) ?? group.key) !== group.key))) return { skipped: "regroup" };

  // Câu kho đã có đề trỏ tới giữ nguyên ảnh và thứ tự phương án: đổi chữ cái của nhóm sang chữ cái trong kho
  const pinned = bank?.questions.length ? bank : null;
  let toBank = identity(n); // vị trí trong nhóm -> vị trí trong kho
  if (pinned && n > 0) {
    const anchor = group.members.find((m) => members.get(m.questionId)!.bankQuestionId === pinned.id);
    if (anchor) {
      const log = (await repo.logs(db, [anchor.questionId]))[0];
      if (!log) return { skipped: "regroup" };
      // đã chuyển đổi: ảnh của dòng chính là ảnh kho, thứ tự trùng nhau
      const map = log.appliedAt ? null : (JSON.parse(log.letterMap) as LetterMap);
      anchor.order.forEach((g, i) => (toBank[g] = map ? index(map[letter(i)] ?? "?") : i));
    } else {
      const stored = pinned.options as string[];
      toBank = group.options.map((o) => stored.indexOf(o));
    }
    if (!isPermutation(toBank, n)) return { skipped: "regroup" };
  }
  const orderInBank = (order: number[]) => order.map((g) => toBank[g]!);

  const copies = group.members.map((m) => {
    const row = members.get(m.questionId)!;
    return { answer: mapped(row.answer, letterMapOf(orderInBank(m.order))), source: row.exam.answerSource };
  });
  const resolved = resolveBankAnswer(copies);
  // Chọn đáp án sửa tay bị số đông phản đối, hoặc có đáp án thật mà không chữ nào nằm trên ảnh: để người xem lại
  const unusable = !resolved.answer && [...members.values()].some((m) => m.answer.trim() && (m.exam.answerSource === "MANUAL" || m.exam.answerSource === "AI"));
  let next = { answer: resolved.answer, status: resolved.doubt || unusable ? "NEEDS_REVIEW" : "OK" };
  let review: ReviewItem | undefined;
  if (resolved.conflict) {
    const solved = ai[group.key] ? remapByText(ai[group.key]!.answer, ai[group.key]!.options, group.options) : "";
    const given = solved ? mapped(solved, letterMapOf(toBank)) : "";
    // Đáp án AI đã giữ viết theo phương án của câu kho: câu kho không còn đề nào sẽ nhận thứ tự mới nên phải đổi chữ theo
    const earlier = bank && bank.status === "NEEDS_REVIEW" && bank.answer ? bank.answer : "";
    const retained = earlier && !pinned ? remapByText(earlier, bank!.options as string[], group.options) : earlier;
    if (given) next = { answer: given, status: "NEEDS_REVIEW" };
    else if (retained) next = { answer: retained, status: "NEEDS_REVIEW" };
    else {
      next = { answer: "", status: "NEEDS_REVIEW" };
      const canonical = group.members.find((m) => m.questionId === group.canonical)!;
      review = { key: group.key, subject: group.subject, imagePath: canonical.imagePath, options: group.options, choose: group.choose, candidates: candidatesOf(group, members) };
    }
  }

  // Câu đã có đề chuyển sang kho: các đề đó đang hiện đúng đáp án chung, lượt dò chỉ nối thêm. Bản khác ý thì chờ người duyệt.
  const linkedLogs = bank?.questions.length ? await repo.logs(db, bank.questions.map((q) => q.id)) : [];
  const cut = new Set(linkedLogs.filter((l) => l.appliedAt).map((l) => l.examQuestionId));
  const kept = bank && cut.size ? bank : null;
  if (kept) {
    const disagrees = group.members.some((m, i) => {
      const row = members.get(m.questionId)!;
      return !cut.has(m.questionId) && COUNTED.has(row.exam.answerSource) && !!row.answer.trim() && answerKey(copies[i]!.answer) !== answerKey(kept.answer);
    });
    next = { answer: kept.answer, status: disagrees ? "NEEDS_REVIEW" : kept.status };
    review = undefined;
  }

  const canonical = members.get(group.canonical)!;
  const topic = kept ? kept.topic : ((pinned ? pinned.topic : null) ?? canonical.topic ?? mostCommon([...members.values()].map((m) => m.topic)));
  const picture = { imagePath: canonical.imagePath, imageHash: canonical.imageHash, stem: group.stem, options: group.options, chooseCount: group.choose };
  const fresh = group.members.filter((m) => members.get(m.questionId)!.bankQuestionId === null);
  const same = !!bank && fresh.length === 0 && bank.answer === next.answer && bank.status === next.status && bank.topic === topic;
  const result: GroupResult = { created: !bank, linked: fresh.length, unchanged: same, review };
  if (dryRun) return result;
  // Liên kết ghi trước khi có cột dấu nội dung ảnh: bổ sung dấu cho nhật ký (không tính là thay đổi)
  const logged = new Map((await repo.logs(db, group.members.map((m) => m.questionId))).map((l) => [l.examQuestionId, l]));
  for (const m of group.members) if (members.get(m.questionId)!.bankQuestionId !== null && logged.get(m.questionId)?.imageMd5 === null) await repo.setLogMd5(db, m.questionId, m.imageMd5);
  if (same) return result;

  const data = { ...next, topic, ...(pinned ? {} : picture) };
  const bankId = bank ? (await repo.update(db, bank.id, data), bank.id) : (await repo.create(db, { ...picture, ...data, subjectCode: group.subject, matchKey: group.key })).id;
  for (const m of fresh) {
    const row = members.get(m.questionId)!;
    await repo.link(db, row.id, bankId);
    await repo.saveLog(db, { bankQuestionId: bankId, examQuestionId: row.id, oldImagePath: row.imagePath, oldAnswer: row.answer, letterMap: JSON.stringify(letterMapOf(orderInBank(m.order))), reason: m.reason, imageMd5: m.imageMd5 });
  }
  return result;
}

export const questionBankService = {
  /** onlyNew: chỉ câu chưa vào kho, kèm một dòng đại diện cho mỗi câu kho cùng môn để so. */
  async exportRows({ onlyNew = false } = {}): Promise<ExportRow[]> {
    const rows = (await repo.eligibleQuestions())
      .filter((q) => !onlyNew || q.bankQuestionId === null)
      .map((q) => ({ questionId: q.id, threadId: q.exam.threadId, subject: q.exam.subjectCode!.toUpperCase(), number: q.number, imagePath: q.imagePath, examCreatedAt: q.exam.createdAt.toISOString() }));
    if (!onlyNew || !rows.length) return rows;
    return [...rows, ...(await representatives([...new Set(rows.map((r) => r.subject))]))];
  },

  /** Ghi các nhóm vào kho, mỗi nhóm một transaction: dừng giữa chừng rồi chạy lại thì làm tiếp. Chỉ ghi cột bank_question_id của đề. */
  async apply(file: GroupsFile, ai: AiAnswers, { dryRun }: { dryRun: boolean }): Promise<ApplyReport> {
    const detached = (await staleLinks()).stale.map((s) => s.id).sort((a, b) => a - b);
    const report: ApplyReport = { created: 0, linked: 0, unchanged: 0, detached, skipped: [], needsReview: [] };
    const stale = new Set(detached);
    if (!dryRun && detached.length) await prisma.$transaction((tx) => repo.unlink(tx, detached), { timeout: TX_TIMEOUT_MS });
    const elsewhere = new Map(file.groups.flatMap((g) => g.members.map((m) => [m.questionId, g.key] as const)));
    // Đọc ảnh trước, ngoài transaction: các nhóm vẫn ghi lần lượt
    const md5s = await fileMd5s(file.groups.flatMap((g) => g.members.map((m) => m.imagePath)));
    for (const group of file.groups) {
      const r = dryRun ? await applyGroup(prisma, group, ai, elsewhere, stale, md5s, true) : await prisma.$transaction((tx) => applyGroup(tx, group, ai, elsewhere, stale, md5s, false), { timeout: TX_TIMEOUT_MS });
      if (r.skipped) {
        report.skipped.push({ key: group.key, why: r.skipped });
        continue;
      }
      report.created += r.created ? 1 : 0;
      report.linked += r.linked ?? 0;
      report.unchanged += r.unchanged ? 1 : 0;
      if (r.review) report.needsReview.push(r.review);
    }
    return report;
  },

  async verify() {
    const [eligible, unused, links] = await Promise.all([repo.eligibleQuestions(), repo.countUnusedBank(), staleLinks()]);
    const { linked, logOf, stale } = links;
    const unlinked = eligible.filter((q) => q.bankQuestionId === null).map((q) => q.id);
    const changed = new Set(stale.filter((s) => s.why === "picture").map((s) => s.id));
    const problems = [
      ...linked.filter((q) => !isBankExam(q.exam)).map((q) => `exam question ${q.id}: exam is outside the bank rule (run bank release)`),
      ...linked.filter((q) => q.exam.subjectCode?.toUpperCase() !== q.bankQuestion!.subjectCode).map((q) => `exam question ${q.id}: subject differs from bank question ${q.bankQuestionId}`),
      ...linked.filter((q) => changed.has(q.id)).map((q) => `exam question ${q.id}: picture changed since it was linked`),
      ...linked.filter((q) => logOf.get(q.id)?.bankQuestionId !== q.bankQuestionId).map((q) => `exam question ${q.id}: linked without a merge log row`),
    ];
    // Câu kho không còn đề nào trỏ tới được giữ lại (xoá đề, đổi ảnh): chỉ đếm, không phải lỗi
    return { eligible: eligible.length, linked: eligible.length - unlinked.length, unlinked, unused, problems };
  },
};
