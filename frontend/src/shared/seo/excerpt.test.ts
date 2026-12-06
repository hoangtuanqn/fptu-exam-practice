import assert from "node:assert/strict";
import { test } from "node:test";
import { excerpt } from "./excerpt";

test("excerpt skips the notation legend line", () => {
  assert.equal(excerpt("Ký hiệu: 🎯 = có trong đề thi.\n\n## A\n\nHệ điều hành là phần mềm."), "Hệ điều hành là phần mềm.");
});

test("excerpt keeps the opening prose only, cut at a word", () => {
  assert.equal(excerpt("## Mục\n\n**Vấn đề.** Xem [slide](x) và `fork`.\n\n![Hình](y)\n\n| a |\n\n```c\nint x;\n```\n> ghi chú"), "Vấn đề. Xem slide và fork. ghi chú");
  const long = excerpt("chữ ".repeat(100));
  assert.ok(long.length <= 150 && long.endsWith("chữ…"), long);
});
