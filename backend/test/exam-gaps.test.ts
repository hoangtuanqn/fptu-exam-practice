import assert from "node:assert/strict";
import { test } from "node:test";
import { fillGaps } from "../scripts/lib/exam-gaps";

const pic = (n: number) => ({ originalname: `Q${n}.webp`, buffer: Buffer.from(`own${n}`) });
const bank = (have: number) => async (count: number) => Array.from({ length: Math.min(count, have) }, (_, i) => ({ id: i, data: Buffer.from(`bank${i}`) }));
const shown = (r: Awaited<ReturnType<typeof fillGaps>>) => r.files.map((f) => `${f.originalname}:${f.buffer}`);

test("holes are filled from the bank", async () => {
  const r = await fillGaps([pic(4), pic(1)], bank(5));
  assert.deepEqual(shown(r), ["Q1.webp:own1", "Q2.webp:bank0", "Q3.webp:bank1", "Q4.webp:own4"]);
  assert.equal(r.renumbered, false);
});

test("without enough bank questions the rest is renumbered", async () => {
  const r = await fillGaps([pic(1), pic(4)], bank(1));
  assert.deepEqual(shown(r), ["Q1.webp:own1", "Q2.webp:bank0", "Q3.webp:own4"]);
  assert.equal(r.renumbered, true);
});
