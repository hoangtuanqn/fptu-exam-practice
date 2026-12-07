// A folder with missing Q<n> pictures: fill the holes of a short exam, then close what is left by renumbering (the upload needs Q1..Qn).
import { questionNumberOf } from "../../src/utils/exam-upload";

type Picture = { originalname: string; buffer: Buffer };

// The normalizer pads a full exam after its last number, so its holes are not missing questions.
// shortcut: a 60-question exam with 50-59 pictures is not filled, pass the subject size in if that appears.
const FULL_SIZE = 50;

export async function fillGaps(own: Picture[], fillers: (count: number) => Promise<{ id: number; data: Buffer }[]>) {
  const byNumber = new Map(own.map((f) => [questionNumberOf(f.originalname) ?? 0, f.buffer]));
  if (byNumber.has(0) || byNumber.size !== own.length) return { files: own, filled: [], renumbered: false }; // bad names: the upload rejects them
  const gaps = Array.from({ length: Math.max(...byNumber.keys()) }, (_, i) => i + 1).filter((n) => !byNumber.has(n));
  if (!gaps.length) return { files: own, filled: [], renumbered: false };
  const picked = await fillers(Math.min(gaps.length, Math.max(0, FULL_SIZE - own.length)));
  const filled = picked.map((p, i) => ({ number: gaps[i]!, id: p.id }));
  picked.forEach((p, i) => byNumber.set(gaps[i]!, p.data));
  const files = [...byNumber].sort(([a], [b]) => a - b).map(([, buffer], i) => ({ originalname: `Q${i + 1}.webp`, buffer }));
  return { files, filled, renumbered: picked.length < gaps.length };
}
