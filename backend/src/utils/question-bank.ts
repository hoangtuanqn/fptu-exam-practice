// Quy tắc của kho câu hỏi (hàm thuần): đổi chữ cái giữa hai bản của một câu và chốt đáp án chung.
// Thiết kế: docs/superpowers/specs/2026-12-01-question-bank-design.md

/** Chữ cái trên ảnh của đề -> chữ cái của cùng phương án trên ảnh trong kho. Rỗng = câu không đọc được phương án. */
export type LetterMap = Record<string, string>;

const letter = (i: number) => String.fromCharCode(65 + i);

/** order[i] = vị trí (trong kho) của phương án thứ i của bản này. */
export function letterMapOf(order: readonly number[]): LetterMap {
  const seen = new Set(order);
  if (seen.size !== order.length || order.some((n) => !Number.isInteger(n) || n < 0 || n >= order.length)) throw new Error(`Not a permutation: [${order.join(",")}]`);
  return Object.fromEntries(order.map((to, from) => [letter(from), letter(to)]));
}

/** "B A" -> chữ cái trong kho, xếp theo bảng chữ cái. Bảng rỗng thì giữ chữ cái; chữ không có trên ảnh thì báo lỗi. */
export function mapAnswer(answer: string, map: LetterMap): string {
  const identity = Object.keys(map).length === 0;
  const letters = answer.split(/\s+/).filter(Boolean).map((l) => {
    const to = identity ? l : map[l];
    if (!to) throw new Error(`Letter ${l} is not on the picture`);
    return to;
  });
  return [...new Set(letters)].sort().join(" ");
}

export interface AnswerCopy {
  answer: string; // đã đổi sang chữ cái trong kho
  source: string; // nguồn đáp án của đề chứa bản này
}

export interface BankAnswer {
  answer: string;
  source: "MANUAL" | "AI" | "DEFAULT";
  conflict: boolean;
}

const COUNTED = new Set(["MANUAL", "AI"]); // DEFAULT là đáp án tạm, PENDING và FAILED chưa có đáp án thật
const normalize = (answer: string) => [...new Set(answer.split(/\s+/).filter(Boolean))].sort().join(" ");

/** Một đáp án sửa tay thắng; không ai sửa tay thì đa số rõ ràng thắng; còn lại là mâu thuẫn, phải giải. */
export function resolveBankAnswer(copies: readonly AnswerCopy[]): BankAnswer {
  const counted = copies.map((c) => ({ source: c.source, answer: normalize(c.answer) })).filter((c) => c.answer && COUNTED.has(c.source));
  if (counted.length === 0) return { answer: "", source: "DEFAULT", conflict: false };

  const votes = new Map<string, number>();
  for (const c of counted) votes.set(c.answer, (votes.get(c.answer) ?? 0) + 1);
  const manual = new Set(counted.filter((c) => c.source === "MANUAL").map((c) => c.answer));
  if (votes.size === 1) return { answer: counted[0]!.answer, source: manual.size ? "MANUAL" : "AI", conflict: false };
  if (manual.size === 1) return { answer: [...manual][0]!, source: "MANUAL", conflict: false };
  if (manual.size === 0) {
    const [first, second] = [...votes.entries()].sort((a, b) => b[1] - a[1]);
    if (first![1] > second![1]) return { answer: first![0], source: "AI", conflict: false };
  }
  return { answer: "", source: "DEFAULT", conflict: true };
}
