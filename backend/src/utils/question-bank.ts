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

const split = (answer: string) => answer.split(/\s+/).filter(Boolean);
const asSet = (letters: readonly string[]) => [...new Set(letters)].sort().join(" ");

// Đáp án ghép nối / sắp xếp: có chữ lặp, hoặc từ ba chữ trở lên không theo bảng chữ cái. Thứ tự là một phần của đáp án.
export const isSequence = (letters: readonly string[]) => new Set(letters).size < letters.length || (letters.length > 2 && letters.some((l, i) => i > 0 && l < letters[i - 1]!));

/**
 * Chữ cái của một bản đổi sang chữ cái trong kho. Không đổi gì (bảng rỗng hoặc giữ nguyên vị trí) thì giữ nguyên văn đáp án;
 * đổi chữ thì đáp án thường xếp theo bảng chữ cái, đáp án theo thứ tự giữ vị trí. Chữ không có trên ảnh thì báo lỗi,
 * trừ đáp án theo thứ tự không đổi chữ (chữ có thể chỉ danh sách ghép nối, không phải phương án).
 */
export function mapAnswer(answer: string, map: LetterMap): string {
  const letters = split(answer);
  const sequence = isSequence(letters);
  const entries = Object.entries(map);
  const unchanged = entries.every(([from, to]) => from === to);
  const missing = entries.length > 0 && !(unchanged && sequence) ? letters.find((l) => !map[l]) : undefined;
  if (missing) throw new Error(`Letter ${missing} is not on the picture`);
  if (unchanged) return letters.join(" ");
  const moved = letters.map((l) => map[l]!);
  return sequence ? moved.join(" ") : asSet(moved);
}

/** Đổi chữ cái; đáp án không đặt được lên bảng đổi chữ (gõ chữ ngoài phương án) thì giữ nguyên văn. */
export function translateAnswer(answer: string, map: LetterMap): string {
  try {
    return mapAnswer(answer, map);
  } catch {
    return answer;
  }
}

export interface AnswerCopy {
  answer: string; // đã đổi sang chữ cái trong kho
  source: string; // nguồn đáp án của đề chứa bản này
}

export interface BankAnswer {
  answer: string;
  source: "MANUAL" | "AI" | "DEFAULT";
  conflict: boolean;
  doubt?: true; // đáp án sửa tay được chọn dù ít bản hơn một đáp án khác: người cần xem lại
}

export const COUNTED = new Set(["MANUAL", "AI"]); // DEFAULT là đáp án tạm, PENDING và FAILED chưa có đáp án thật
// Khoá so sánh: đáp án thường không kể thứ tự, đáp án theo thứ tự phải trùng từng vị trí
const keyOf = (letters: readonly string[]) => (isSequence(letters) ? letters.join(" ") : asSet(letters));
/** Hai đáp án cùng nghĩa khi cùng khoá (đáp án theo thứ tự thì thứ tự là một phần của khoá). */
export const answerKey = (answer: string) => keyOf(split(answer));

/** Một đáp án sửa tay thắng; không ai sửa tay thì đa số rõ ràng thắng; còn lại là mâu thuẫn, phải giải. */
export function resolveBankAnswer(copies: readonly AnswerCopy[]): BankAnswer {
  const counted = copies.map((c) => ({ source: c.source, text: split(c.answer).join(" "), answer: keyOf(split(c.answer)) })).filter((c) => c.answer && COUNTED.has(c.source));
  if (counted.length === 0) return { answer: "", source: "DEFAULT", conflict: false };

  const votes = new Map<string, number>();
  for (const c of counted) votes.set(c.answer, (votes.get(c.answer) ?? 0) + 1);
  const manual = new Set(counted.filter((c) => c.source === "MANUAL").map((c) => c.answer));
  // Đáp án thắng: các bản ghi giống hệt nhau thì giữ nguyên văn, khác cách viết thì ghi theo khoá
  const written = (key: string) => {
    const texts = new Set(counted.filter((c) => c.answer === key).map((c) => c.text));
    return texts.size === 1 ? [...texts][0]! : key;
  };
  if (votes.size === 1) return { answer: written(counted[0]!.answer), source: manual.size ? "MANUAL" : "AI", conflict: false };
  if (manual.size === 1) {
    const key = [...manual][0]!;
    const outvoted = Math.max(...votes.values()) > votes.get(key)!;
    return { answer: written(key), source: "MANUAL", conflict: false, ...(outvoted && { doubt: true as const }) };
  }
  if (manual.size === 0) {
    const [first, second] = [...votes.entries()].sort((a, b) => b[1] - a[1]);
    if (first![1] > second![1]) return { answer: written(first![0]), source: "AI", conflict: false };
  }
  return { answer: "", source: "DEFAULT", conflict: true };
}
