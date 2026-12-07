import assert from "node:assert/strict";
import { test } from "node:test";
import { isXmas, seasonHeadScript } from "./season";

test("head script is valid JavaScript", () => {
  assert.doesNotThrow(() => new Function(seasonHeadScript));
});

test("isXmas follows the flag until the end date, force wins", () => {
  assert.equal(isXmas(true, new Date(2026, 11, 6)), true);
  assert.equal(isXmas(false, new Date(2026, 11, 6)), false);
  assert.equal(isXmas(true, new Date(2027, 0, 6)), false);
  assert.equal(isXmas(false, new Date(2026, 11, 6), "xmas"), true);
  assert.equal(isXmas(true, new Date(2026, 11, 6), "off"), false);
});
