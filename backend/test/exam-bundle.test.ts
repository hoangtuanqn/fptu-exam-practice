import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bundleQuestion, questionFromBundle } from "../scripts/lib/exam-bundle";

// Gói chép đề giữa hai database không được mang theo id của máy nguồn (kể cả liên kết kho câu hỏi)
describe("exam bundle", () => {
  const row = { id: 7, examId: "e1", number: 1, name: "Q1", imagePath: "p", sourceImage: "", mediaUrl: null, answer: "A", isReference: false, topic: null, bankQuestionId: 42, imageHash: new Uint8Array([1, 2, 3]) };

  it("leaves the source ids out of the export", () => {
    const q = bundleQuestion(row);
    assert.deepEqual([Object.keys(q).includes("id"), Object.keys(q).includes("bankQuestionId"), q.imageHash, q.answer], [false, false, "AQID", "A"]);
  });

  it("drops them from an older bundle on import", () => {
    const q = questionFromBundle({ ...bundleQuestion(row), id: 7, bankQuestionId: 42, examId: "e1" });
    assert.deepEqual([q.id, q.bankQuestionId, q.examId, [...q.imageHash!], q.number], [undefined, undefined, undefined, [1, 2, 3], 1]);
  });
});
