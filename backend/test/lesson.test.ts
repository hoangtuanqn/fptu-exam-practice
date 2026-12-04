import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canOpenLesson, parseLessonFile, passExpiry, withFigureUrls } from "../src/utils/lesson";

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
    assert.equal(parseLessonFile(FILE.replace('"answer":"B"', '"answer":""')).questions[0]!.answer, ""); // answer still being checked
  });

  it("opens chapter 1 to members, later chapters with a pass or to admin, drafts to admin", () => {
    const pro = { role: "USER", proExpiresAt: new Date(Date.now() + 60_000) };
    const admin = { role: "ADMIN" };
    assert.equal(canOpenLesson({ chapter: 1, published: true }, pro, false), true);
    assert.equal(canOpenLesson({ chapter: 2, published: true }, pro, false), false); // Pro does not open it
    assert.equal(canOpenLesson({ chapter: 0, published: true }, pro, false), false);
    assert.equal(canOpenLesson({ chapter: 2, published: true }, pro, true), true);
    assert.equal(canOpenLesson({ chapter: 1, published: false }, pro, true), false);
    assert.equal(canOpenLesson({ chapter: 2, published: false }, admin, false), true);
  });

  it("adds 180 days to the later of now and the current end", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const day = 86_400_000;
    assert.equal(passExpiry(null, now).getTime(), now.getTime() + 180 * day);
    assert.equal(passExpiry(new Date(now.getTime() - day), now).getTime(), now.getTime() + 180 * day);
    assert.equal(passExpiry(new Date(now.getTime() + 10 * day), now).getTime(), now.getTime() + 190 * day);
  });

  it("turns slide: picture references into links", () => {
    const out = withFigureUrls("![Figure 1-1.](slide:ch01-p03.webp) ![x](slide:../a.webp)", (file) => `https://x/${file}`);
    assert.equal(out, "![Figure 1-1.](https://x/ch01-p03.webp) ![x](slide:../a.webp)");
  });
});
