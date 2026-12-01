import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { letterMapOf, mapAnswer, resolveBankAnswer } from "../src/utils/question-bank";

const copies = (...rows: [string, string][]) => rows.map(([answer, source]) => ({ answer, source }));

describe("letterMapOf", () => {
  it("maps each letter of a copy to the letter of the same option on the bank picture", () => {
    assert.deepEqual(letterMapOf([2, 0, 1]), { A: "C", B: "A", C: "B" });
    assert.deepEqual(letterMapOf([]), {});
  });

  it("refuses an order that is not a permutation", () => {
    assert.throws(() => letterMapOf([0, 0]));
    assert.throws(() => letterMapOf([1, 2]));
    assert.throws(() => letterMapOf([0.5, 1]));
  });
});

describe("mapAnswer", () => {
  it("rewrites the letters and sorts them", () => {
    assert.equal(mapAnswer("B A", { A: "C", B: "A", C: "B" }), "A C");
  });

  it("leaves the answer as it is when the question has no readable options", () => {
    assert.equal(mapAnswer("B", {}), "B");
    assert.equal(mapAnswer("", { A: "A" }), "");
  });

  it("refuses a letter the picture does not have", () => {
    assert.throws(() => mapAnswer("D", { A: "A" }));
  });
});

// Câu ghép nối / sắp xếp lưu đáp án theo vị trí: thứ tự (và chữ lặp) là một phần của đáp án
describe("sequence answers", () => {
  const eight = letterMapOf([0, 1, 2, 3, 4, 5, 6, 7]);

  it("stay exactly as stored when the option order does not change", () => {
    assert.equal(mapAnswer("H C G D F E B A", eight), "H C G D F E B A");
    assert.equal(mapAnswer("F A", eight), "F A");
    assert.equal(mapAnswer("F D B I E J H G A C", eight), "F D B I E J H G A C"); // letters of the matched list, not of the options
  });

  it("keep their positions when the letters are rewritten", () => {
    assert.equal(mapAnswer("D A A", { A: "B", B: "A", C: "C", D: "D" }), "D B B");
    assert.throws(() => mapAnswer("C A B", { A: "B", B: "A" }));
  });

  it("are kept by the bank, and two different orders disagree", () => {
    assert.deepEqual(resolveBankAnswer(copies(["H C G D", "AI"], ["H C G D", "AI"])), { answer: "H C G D", source: "AI", conflict: false });
    assert.deepEqual(resolveBankAnswer(copies(["F A", "AI"])), { answer: "F A", source: "AI", conflict: false });
    assert.equal(resolveBankAnswer(copies(["C A B", "AI"], ["B A C", "AI"])).conflict, true);
  });
});

describe("resolveBankAnswer", () => {
  it("has no answer when only temporary or empty answers exist", () => {
    assert.deepEqual(resolveBankAnswer(copies(["A", "DEFAULT"], ["B", "PENDING"], ["", "AI"])), { answer: "", source: "DEFAULT", conflict: false });
  });

  it("treats the same letters in another order as the same answer", () => {
    assert.deepEqual(resolveBankAnswer(copies(["A C", "AI"], ["C A", "AI"])), { answer: "A C", source: "AI", conflict: false });
    assert.deepEqual(resolveBankAnswer(copies(["B", "AI"], ["B", "MANUAL"])), { answer: "B", source: "MANUAL", conflict: false });
  });

  it("takes the one manual answer over the majority", () => {
    assert.deepEqual(resolveBankAnswer(copies(["B", "MANUAL"], ["A", "AI"], ["A", "AI"])), { answer: "B", source: "MANUAL", conflict: false, doubt: true });
    assert.deepEqual(resolveBankAnswer(copies(["B", "MANUAL"], ["B", "AI"], ["A", "AI"])), { answer: "B", source: "MANUAL", conflict: false });
  });

  it("takes a clear majority when nothing is manual", () => {
    assert.deepEqual(resolveBankAnswer(copies(["A", "AI"], ["A", "AI"], ["B", "AI"])), { answer: "A", source: "AI", conflict: false });
  });

  it("reports a conflict for a tie or for manual answers that disagree", () => {
    const conflict = { answer: "", source: "DEFAULT", conflict: true };
    assert.deepEqual(resolveBankAnswer(copies(["A", "AI"], ["B", "AI"])), conflict);
    assert.deepEqual(resolveBankAnswer(copies(["A", "MANUAL"], ["B", "MANUAL"], ["A", "AI"])), conflict);
  });

  it("ignores empty answers and temporary sources when counting", () => {
    assert.deepEqual(resolveBankAnswer(copies(["A", "AI"], ["", "AI"], ["B", "DEFAULT"], ["B", "FAILED"])), { answer: "A", source: "AI", conflict: false });
  });
});
