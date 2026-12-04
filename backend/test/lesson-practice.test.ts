import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { examsAsking } from "../src/utils/lesson-practice";

const exam = (id: string, rows: [number, number | null][]) => ({ id, title: id, questions: rows.map(([number, bankQuestionId]) => ({ number, bankQuestionId })) });

describe("examsAsking", () => {
  it("lists each exam once per question, newest first, with the first number asking it", () => {
    const map = examsAsking([exam("new", [[5, 2], [1, 1], [2, null]]), exam("old", [[10, 1], [9, 1]])]);
    assert.deepEqual(map.get(1), [{ id: "new", title: "new", number: 1 }, { id: "old", title: "old", number: 9 }]);
    assert.deepEqual(map.get(2), [{ id: "new", title: "new", number: 5 }]);
    assert.equal(map.size, 2);
  });
});
