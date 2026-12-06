import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { SubjectIndex } from "./SubjectIndex";

// Mọi môn có đề (kể cả kỳ ngoài 0-9 hay chưa phân kỳ) có liên kết trên mục lục; môn 0 đề thì không
test("SubjectIndex links exactly the subjects with exams", () => {
  const subjects = [
    { code: "AAA101", name: "A", total: 2, ready: 2, semester: 1 },
    { code: "BBB101", name: "B", total: 1, ready: 1, semester: 12 },
    { code: "CCC101", name: "C", total: 3, ready: 3, semester: null },
    { code: "DDD101", name: "D", total: 0, ready: 0, semester: 2 },
  ];
  const html = renderToStaticMarkup(createElement(SubjectIndex, { subjects }));
  const links = [...html.matchAll(/href="(\/mon\/[^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links.sort(), ["/mon/aaa101/", "/mon/bbb101/", "/mon/ccc101/"]);
});
