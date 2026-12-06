import assert from "node:assert/strict";
import { test } from "node:test";
import { countdownParts } from "./countdown";

test("splits the time left into days, hours, minutes, seconds", () => {
  assert.deepEqual(countdownParts(new Date(2026, 11, 6, 22, 57, 4)), { days: 18, hours: 1, minutes: 2, seconds: 56 });
});

test("last second counts as 0:0:0:1, the target itself is over", () => {
  assert.deepEqual(countdownParts(new Date(2026, 11, 24, 23, 59, 59)), { days: 0, hours: 0, minutes: 0, seconds: 1 });
  assert.equal(countdownParts(new Date(2026, 11, 25, 0, 0, 0)), null);
  assert.equal(countdownParts(new Date(2026, 11, 31, 12)), null);
});

test("after new year it does not count down to next December", () => {
  assert.equal(countdownParts(new Date(2027, 0, 2)), null);
  assert.equal(countdownParts(new Date(2027, 5, 2)), null);
});

test("uses the year of now", () => {
  assert.equal(countdownParts(new Date(2027, 10, 25))?.days, 30);
});
