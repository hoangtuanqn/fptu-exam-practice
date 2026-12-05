import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { prisma } from "../src/configs/prisma";
import { lessonService } from "../src/services/lesson.service";

// No database: the Prisma delegates are stubbed to check the grouping and the pass mapping.
describe("lesson subject list", () => {
  it("groups lessons per subject and attaches the viewer's running passes", async () => {
    const end = new Date("2999-01-01T00:00:00.000Z");
    const lesson = (subjectCode: string, questions: number) => ({ subjectCode, _count: { questions } });
    const stub = <T>(model: object, rows: () => T) => {
      const fn = mock.fn(async () => rows());
      Object.defineProperty(model, "findMany", { value: fn, configurable: true });
      return fn;
    };
    stub(prisma.lesson, () => [lesson("AAA101", 2), lesson("AAA101", 3), lesson("BBB101", 0)]);
    stub(prisma.subject, () => [{ code: "AAA101", name: "A" }]);
    const passes = stub(prisma.subjectPass, () => [{ subjectCode: "BBB101", expiresAt: end }]);

    const guest = await lessonService.subjects(undefined);
    assert.equal(passes.mock.callCount(), 0);
    assert.deepEqual(guest.subjects, [
      { code: "AAA101", name: "A", lessons: 2, questions: 5, expiresAt: null },
      { code: "BBB101", name: "BBB101", lessons: 1, questions: 0, expiresAt: null },
    ]);

    const member = await lessonService.subjects({ id: "u1" });
    assert.equal(passes.mock.callCount(), 1);
    assert.deepEqual(member.subjects.map((s) => s.expiresAt), [null, end]);
  });
});
