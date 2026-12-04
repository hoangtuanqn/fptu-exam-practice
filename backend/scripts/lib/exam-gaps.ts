// A folder with missing Q<n> pictures: fill the holes, then close what is left by renumbering (the upload needs Q1..Qn).
import { questionNumberOf } from "../../src/utils/exam-upload";

type Picture = { originalname: string; buffer: Buffer };

export async function fillGaps(own: Picture[], fillers: (count: number) => Promise<{ id: number; data: Buffer }[]>) {
  const byNumber = new Map(own.map((f) => [questionNumberOf(f.originalname) ?? 0, f.buffer]));
  if (byNumber.has(0) || byNumber.size !== own.length) return { files: own, filled: [], renumbered: false }; // bad names: the upload rejects them
  const gaps = Array.from({ length: Math.max(...byNumber.keys()) }, (_, i) => i + 1).filter((n) => !byNumber.has(n));
  if (!gaps.length) return { files: own, filled: [], renumbered: false };
  const picked = await fillers(gaps.length);
  const filled = picked.map((p, i) => ({ number: gaps[i]!, id: p.id }));
  picked.forEach((p, i) => byNumber.set(gaps[i]!, p.data));
  const files = [...byNumber].sort(([a], [b]) => a - b).map(([, buffer], i) => ({ originalname: `Q${i + 1}.webp`, buffer }));
  return { files, filled, renumbered: picked.length < gaps.length };
}
