import { prisma } from "../configs/prisma";
import { questionBankRepository as repo } from "../repositories/question-bank.repository";
import type { Db } from "../repositories/wallet.repository";
import type { AiAnswers, BankGroup, GroupsFile } from "../rules/requests/question-bank.request";
import { letterMapOf, mapAnswer, resolveBankAnswer, type LetterMap } from "../utils/question-bank";

/** Một câu trong questions.json: đầu vào của công cụ dò câu trùng. */
export interface ExportRow {
  questionId: number;
  threadId: string;
  subject: string;
  number: number;
  imagePath: string;
  examCreatedAt: string;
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
const isPermutation = (order: number[], n: number) => order.length === n && new Set(order).size === n && order.every((v) => v < n);
const TX_TIMEOUT_MS = 30_000;

/** Đáp án của một bản đổi sang chữ cái khác; chữ không có trên ảnh (dữ liệu sai) thì bản đó không được tính. */
const mapped = (answer: string, map: LetterMap) => {
  try {
    return mapAnswer(answer, map);
  } catch {
    return "";
  }
};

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
async function applyGroup(db: Db, group: BankGroup, ai: AiAnswers, elsewhere: Map<number, string>, dryRun: boolean): Promise<GroupResult> {
  const members = new Map((await repo.members(db, group.members.map((m) => m.questionId))).map((q) => [q.id, q]));
  for (const m of group.members) {
    const row = members.get(m.questionId);
    if (!row) return { skipped: "missing-question" };
    if (row.imagePath !== m.imagePath) return { skipped: "image-changed" };
    if (row.exam.subjectCode?.toUpperCase() !== group.subject) return { skipped: "wrong-subject" };
  }
  const n = group.options.length;
  if (!members.has(group.canonical) || group.members.some((m) => !isPermutation(m.order, n))) return { skipped: "bad-order" };

  const linkedIds = [...new Set(group.members.flatMap((m) => members.get(m.questionId)!.bankQuestionId ?? []))];
  if (linkedIds.length > 1) return { skipped: "regroup" };
  const bank = linkedIds.length ? await repo.findById(db, linkedIds[0]!) : await repo.findByKey(db, group.subject, group.key);
  if (bank && (bank.subjectCode !== group.subject || bank.questions.some((q) => (elsewhere.get(q.id) ?? group.key) !== group.key))) return { skipped: "regroup" };

  // Câu kho đã có đề trỏ tới giữ nguyên ảnh và thứ tự phương án: đổi chữ cái của nhóm sang chữ cái trong kho
  const pinned = bank?.questions.length ? bank : null;
  let toBank = identity(n); // vị trí trong nhóm -> vị trí trong kho
  if (pinned && n > 0) {
    const anchor = group.members.find((m) => members.get(m.questionId)!.bankQuestionId === pinned.id);
    if (anchor) {
      const log = (await repo.logs(db, [anchor.questionId]))[0];
      if (!log) return { skipped: "regroup" };
      const map = JSON.parse(log.letterMap) as LetterMap;
      anchor.order.forEach((g, i) => (toBank[g] = index(map[letter(i)] ?? "?")));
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
  let next = { answer: resolved.answer, answerSource: resolved.source as string, status: "OK" };
  let review: ReviewItem | undefined;
  if (resolved.conflict) {
    const given = ai[group.key] ? mapped(ai[group.key]!.answer, letterMapOf(toBank)) : "";
    if (given) next = { answer: given, answerSource: "AI", status: "NEEDS_REVIEW" };
    else if (bank && bank.status === "NEEDS_REVIEW" && bank.answerSource === "AI" && bank.answer) next = { answer: bank.answer, answerSource: "AI", status: "NEEDS_REVIEW" };
    else {
      next = { answer: "", answerSource: "DEFAULT", status: "NEEDS_REVIEW" };
      const canonical = group.members.find((m) => m.questionId === group.canonical)!;
      review = { key: group.key, subject: group.subject, imagePath: canonical.imagePath, options: group.options, choose: group.choose, candidates: candidatesOf(group, members) };
    }
  }

  const canonical = members.get(group.canonical)!;
  const topic = (pinned ? pinned.topic : null) ?? canonical.topic ?? mostCommon([...members.values()].map((m) => m.topic));
  const picture = { imagePath: canonical.imagePath, imageHash: canonical.imageHash, stem: group.stem, options: group.options, chooseCount: group.choose };
  const fresh = group.members.filter((m) => members.get(m.questionId)!.bankQuestionId === null);
  const same = !!bank && fresh.length === 0 && bank.answer === next.answer && bank.answerSource === next.answerSource && bank.status === next.status && bank.topic === topic;
  const result: GroupResult = { created: !bank, linked: fresh.length, unchanged: same, review };
  if (dryRun || same) return result;

  const data = { ...next, topic, ...(pinned ? {} : picture) };
  const bankId = bank ? (await repo.update(db, bank.id, data), bank.id) : (await repo.create(db, { ...picture, ...data, subjectCode: group.subject, matchKey: group.key })).id;
  for (const m of fresh) {
    const row = members.get(m.questionId)!;
    await repo.link(db, row.id, bankId);
    await repo.saveLog(db, { bankQuestionId: bankId, examQuestionId: row.id, oldImagePath: row.imagePath, oldAnswer: row.answer, letterMap: JSON.stringify(letterMapOf(orderInBank(m.order))), reason: m.reason });
  }
  return result;
}

export const questionBankService = {
  async exportRows(): Promise<ExportRow[]> {
    const rows = await repo.eligibleQuestions();
    return rows.map((q) => ({ questionId: q.id, threadId: q.exam.threadId, subject: q.exam.subjectCode!.toUpperCase(), number: q.number, imagePath: q.imagePath, examCreatedAt: q.exam.createdAt.toISOString() }));
  },

  /** Ghi các nhóm vào kho, mỗi nhóm một transaction: dừng giữa chừng rồi chạy lại thì làm tiếp. Chỉ ghi cột bank_question_id của đề. */
  async apply(file: GroupsFile, ai: AiAnswers, { dryRun }: { dryRun: boolean }): Promise<ApplyReport> {
    const report: ApplyReport = { created: 0, linked: 0, unchanged: 0, skipped: [], needsReview: [] };
    const elsewhere = new Map(file.groups.flatMap((g) => g.members.map((m) => [m.questionId, g.key] as const)));
    for (const group of file.groups) {
      const r = dryRun ? await applyGroup(prisma, group, ai, elsewhere, true) : await prisma.$transaction((tx) => applyGroup(tx, group, ai, elsewhere, false), { timeout: TX_TIMEOUT_MS });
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
    const [eligible, linked, orphans, logs] = await Promise.all([repo.eligibleQuestions(), repo.linkedWithSubjects(), repo.unlinkedBankIds(), repo.loggedPairs()]);
    const unlinked = eligible.filter((q) => q.bankQuestionId === null).map((q) => q.id);
    const logged = new Set(logs.map((l) => `${l.examQuestionId}:${l.bankQuestionId}`));
    const problems = [
      ...linked.filter((q) => q.exam.subjectCode?.toUpperCase() !== q.bankQuestion!.subjectCode).map((q) => `exam question ${q.id}: subject differs from bank question ${q.bankQuestionId}`),
      ...orphans.map((b) => `bank question ${b.id}: no exam question links to it`),
      ...linked.filter((q) => !logged.has(`${q.id}:${q.bankQuestionId}`)).map((q) => `exam question ${q.id}: linked without a merge log row`),
    ];
    return { eligible: eligible.length, linked: eligible.length - unlinked.length, unlinked, problems };
  },
};
