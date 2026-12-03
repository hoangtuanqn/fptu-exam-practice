import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupPractice } from "../src/utils/lesson-practice";

const bank = (id: number, topic: string | null) => ({ id, topic, answer: "A", status: "OK", imagePath: `bank/x/${id}.webp` });
const exam = (id: string, rows: [number, ReturnType<typeof bank>][]) => ({ id, title: id, questions: rows.map(([number, bankQuestion]) => ({ number, bankQuestion })) });

describe("groupPractice", () => {
  it("merges a repeated question, keeps where it appears, drops nothing", () => {
    const a = bank(1, "Files"), b = bank(2, "Files"), c = bank(3, null);
    const chapters = groupPractice([exam("new", [[5, b], [1, a], [2, c]]), exam("old", [[9, a], [10, a]])], [{ number: 4, title: "Files" }]);
    assert.deepEqual(chapters.map((x) => x.number), [4, 0]);
    assert.deepEqual(chapters[0]!.questions.map((q) => q.question.id), [1, 2]); // most repeated first
    assert.deepEqual(chapters[0]!.questions[0]!.exams, [{ id: "new", title: "new", number: 1 }, { id: "old", title: "old", number: 9 }]);
    assert.equal(chapters[1]!.questions[0]!.question.id, 3);
  });
});
