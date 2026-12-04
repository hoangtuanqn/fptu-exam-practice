import assert from "node:assert/strict";
import { test } from "node:test";
import { inParallel } from "../scripts/lib/in-parallel";

test("runs every item once, never above the limit", async () => {
  let running = 0;
  let peak = 0;
  const done: number[] = [];
  await inParallel([1, 2, 3, 4, 5], async (n) => {
    peak = Math.max(peak, ++running);
    await new Promise((r) => setTimeout(r, 5));
    running--;
    done.push(n);
  }, 2);
  assert.equal(peak, 2);
  assert.deepEqual(done.sort(), [1, 2, 3, 4, 5]);
});
