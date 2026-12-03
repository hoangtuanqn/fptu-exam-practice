import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canOpenLesson, parseLessonFile, sameAnswer, withFigureUrls } from "../src/utils/lesson";

const FILE = `---
{"title":"OS là gì","chapter":1,"slug":"os-la-gi","position":1,"published":false,"questions":[{"key":"${"a".repeat(40)}","answer":"B"}]}
---
**Vấn đề.** Nội dung.
`;

describe("lesson", () => {
  it("parses a lesson file, with either line ending", () => {
    for (const text of [FILE, FILE.replace(/\n/g, "\r\n")]) {
      const l = parseLessonFile(text);
      assert.equal(l.title, "OS là gì");
      assert.equal(l.questions[0]!.answer, "B");
      assert.match(l.content, /^\*\*Vấn đề/);
    }
    assert.throws(() => parseLessonFile("no header"));
  });

  it("opens chapter 1 to members, later chapters to Pro or admin, drafts to admin", () => {
    const pro = { role: "USER", proExpiresAt: new Date(Date.now() + 60_000) };
    const free = { role: "USER", proExpiresAt: null };
    const admin = { role: "ADMIN", proExpiresAt: null };
    assert.equal(canOpenLesson({ chapter: 1, published: true }, free), true);
    assert.equal(canOpenLesson({ chapter: 2, published: true }, free), false);
    assert.equal(canOpenLesson({ chapter: 0, published: true }, free), false);
    assert.equal(canOpenLesson({ chapter: 2, published: true }, pro), true);
    assert.equal(canOpenLesson({ chapter: 1, published: false }, pro), false);
    assert.equal(canOpenLesson({ chapter: 2, published: false }, admin), true);
  });

  it("turns slide: picture references into links", () => {
    const out = withFigureUrls("![Figure 1-1.](slide:ch01-p03.png) ![x](slide:../a.png)", (file) => `https://x/${file}`);
    assert.equal(out, "![Figure 1-1.](https://x/ch01-p03.png) ![x](slide:../a.png)");
  });

  it("compares answers as sets of letters", () => {
    assert.equal(sameAnswer("A C", ["C", "A"]), true);
    assert.equal(sameAnswer("A C", ["A"]), false);
    assert.equal(sameAnswer("B", ["B", "C"]), false);
    assert.equal(sameAnswer("", []), false);
  });
});
