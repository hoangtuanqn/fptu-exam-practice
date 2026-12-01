// Đổi chữ cái trong lịch sử của một đề khi câu chuyển sang ảnh kho có thứ tự phương án khác (hàm thuần).
import { BANK_STORAGE_DIR } from "../constants/crawler";
import { isSequence, type LetterMap } from "./question-bank";

type Maps = ReadonlyMap<number, LetterMap>; // số câu -> bảng đổi chữ, chỉ câu đổi thứ tự

const AUTO_VOTE = /^[A-Z](, [A-Z])*$/; // bình luận hệ thống tạo khi bấm chọn đáp án: "A, C"

export const reorders = (map: LetterMap) => Object.entries(map).some(([from, to]) => from !== to);

/** Chữ lạ giữ nguyên; đáp án thường xếp lại theo bảng chữ cái, đáp án theo thứ tự giữ vị trí. */
export function remapLetters(chosen: readonly string[], map: LetterMap): string[] {
  const moved = chosen.map((l) => map[l] ?? l);
  return isSequence(chosen) ? moved : moved.sort();
}

export const remapAnswerText = (answer: string, map: LetterMap) => remapLetters(answer.split(/\s+/).filter(Boolean), map).join(" ");

export const remapCommentBody = (body: string, map: LetterMap) => (AUTO_VOTE.test(body) ? remapLetters(body.split(", "), map).join(", ") : body);

/** exam_attempts.details: đổi chữ đã chọn và chữ đúng; kết quả chấm giữ nguyên. */
export function remapAttemptDetails<T extends { number: number; chosen: string[]; correct: string[] }>(details: readonly T[], maps: Maps): T[] {
  return details.map((d) => {
    const map = maps.get(d.number);
    return map ? { ...d, chosen: remapLetters(d.chosen, map), correct: remapLetters(d.correct, map) } : d;
  });
}

/** practice_sessions.answers: { "<số câu>": ["A"] }. */
export function remapAnswersJson(answers: Record<string, string[]>, maps: Maps): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(answers).map(([number, chosen]) => {
      const map = maps.get(Number(number));
      return [number, map ? remapLetters(chosen, map) : chosen];
    }),
  );
}

export const bankImagePath = (subject: string, id: number, md5: string) =>
  `${BANK_STORAGE_DIR}/${subject.toUpperCase().replace(/[^A-Z0-9_-]/g, "_")}/${id}-${md5.slice(0, 8)}.webp`;
