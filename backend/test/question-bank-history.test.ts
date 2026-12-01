import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bankImagePath, remapAnswersJson, remapAttemptDetails, remapCommentBody, remapLetters } from "../src/utils/bank-history";

const same = { A: "A", B: "B", C: "C" };
const swap = { A: "B", B: "A", C: "C" };

describe("question bank history remap", () => {
  it("keeps letters when the option order is the same", () => {
    assert.deepEqual(remapLetters(["B", "C"], same), ["B", "C"]);
    assert.deepEqual(remapLetters(["B"], {}), ["B"]);
  });

  it("moves letters to the bank order, sorted, and leaves letters it does not know", () => {
    assert.deepEqual(remapLetters(["B"], swap), ["A"]);
    assert.deepEqual(remapLetters(["A", "C"], swap), ["B", "C"]);
    assert.deepEqual(remapLetters(["A", "F"], swap), ["B", "F"]);
    assert.deepEqual(remapLetters([], swap), []);
  });

  it("keeps the position of ordering answers", () => {
    assert.deepEqual(remapLetters(["C", "A", "B"], swap), ["C", "B", "A"]);
  });

  it("rewrites chosen and correct letters of the changed questions only, never the outcome", () => {
    const details = [
      { number: 1, chosen: ["B"], correct: ["A"], outcome: "wrong" as const },
      { number: 2, chosen: ["B"], correct: ["B"], outcome: "correct" as const },
    ];
    assert.deepEqual(remapAttemptDetails(details, new Map([[1, swap]])), [{ number: 1, chosen: ["A"], correct: ["B"], outcome: "wrong" }, details[1]]);
  });

  it("rewrites the saved answers of a practice session by question number", () => {
    assert.deepEqual(remapAnswersJson({ "1": ["A"], "2": ["A"], "3": [] }, new Map([[1, swap], [3, swap]])), { "1": ["B"], "2": ["A"], "3": [] });
  });

  it("rewrites an automatic vote comment and leaves any other text", () => {
    assert.equal(remapCommentBody("A, C", swap), "B, C");
    assert.equal(remapCommentBody("A", swap), "B");
    assert.equal(remapCommentBody("A đúng nhé", swap), "A đúng nhé");
  });

  it("names a bank picture by subject, question and content", () => {
    assert.equal(bankImagePath("tst101", 7, "abcdef0123456789abcdef0123456789"), "bank/TST101/7-abcdef01.webp");
    assert.equal(bankImagePath("a/..b", 7, "abcdef0123456789abcdef0123456789"), "bank/A___B/7-abcdef01.webp");
  });
});
