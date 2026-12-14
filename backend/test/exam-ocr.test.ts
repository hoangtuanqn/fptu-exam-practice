import assert from "node:assert/strict";
import { test } from "node:test";
import { numbersOf, textColumns } from "../scripts/lib/exam-ocr";

test("tables and code join the stem, images become figures", () => {
  const row = textColumns({
    text: "t",
    stem: ["Look."],
    choose: 1,
    materials: [
      { type: "table", rows: [["a", "b"]] },
      { type: "code", lines: ["x = 1"] },
      { type: "image", file: "material/Q1-1.webp" },
    ],
  });
  assert.equal(row.stem, "Look.\na | b\nx = 1");
  assert.deepEqual(row.figures, ["material/Q1-1.webp"]);
  assert.equal(row.hasFigure, true);
});

test("numbers are used only when the folder is exactly Q1..Qn", () => {
  assert.equal(numbersOf(["Q2.webp", "Q1.webp"])?.get("Q2.webp"), 2);
  assert.equal(numbersOf(["Q1.webp", "Q3.webp"]), null);
  assert.equal(numbersOf(["Q1.webp", "cover.webp"]), null);
});
